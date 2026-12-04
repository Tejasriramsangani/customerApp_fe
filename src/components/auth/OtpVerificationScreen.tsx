"use client";
import { Button } from '../ui';
import styles from './Authentication.module.css';
import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Edit2, Loader2, Sparkles } from 'lucide-react';
import { apiClient, getApiErrorMessage, normalizeMobile } from '../../lib/api-client';
import { useAuth } from '../../context/AuthContext';
interface OtpVerificationScreenProps {
    mobileNumber: string;
    /** OTP returned by the backend when SMS_PROVIDER=mock; null when a real SMS was sent. */
    initialDevOtp?: string | null;
    onBack: () => void;
    onEditMobile: () => void;
    onSuccess: (isNewUser: boolean) => void;
}
export const OtpVerificationScreen: React.FC<OtpVerificationScreenProps> = ({ mobileNumber, initialDevOtp = null, onEditMobile, onSuccess, }) => {
    const { login } = useAuth();
    const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
    const [timer, setTimer] = useState(30);
    const [isVerifying, setIsVerifying] = useState(false);
    const [isResending, setIsResending] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [devOtp, setDevOtp] = useState<string | null>(initialDevOtp);
    const [isExiting, setIsExiting] = useState(false);
    const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
    const verificationInFlightRef = useRef(false);
    const mountedRef = useRef(true);
    const exitTimerRef = useRef<number | null>(null);
    // 30s Countdown Timer
    useEffect(() => {
        if (timer <= 0)
            return;
        const interval = setInterval(() => {
            setTimer((prev) => prev - 1);
        }, 1000);
        return () => clearInterval(interval);
    }, [timer]);
    // Auto-focus first input box
    useEffect(() => {
        inputRefs.current[0]?.focus();
    }, []);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            if (exitTimerRef.current !== null)
                window.clearTimeout(exitTimerRef.current);
        };
    }, []);
    const handleEdit = () => {
        setIsExiting(true);
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        exitTimerRef.current = window.setTimeout(onEditMobile, reduceMotion ? 0 : 300);
    };
    const handleChange = (index: number, value: string) => {
        const cleanVal = value.replace(/\D/g, '');
        if (!cleanVal) {
            const updated = [...otp];
            updated[index] = '';
            setOtp(updated);
            return;
        }
        if (cleanVal.length >= 6) {
            const fullCode = cleanVal.slice(0, 6);
            setOtp(fullCode.split(''));
            if (errorMessage)
                setErrorMessage(null);
            inputRefs.current[5]?.focus();
            void handleVerify(fullCode);
            return;
        }
        // Single digit input
        const char = cleanVal.slice(-1);
        const updated = [...otp];
        updated[index] = char;
        setOtp(updated);
        if (errorMessage)
            setErrorMessage(null);
        // Auto-advance to next input
        if (index < 5) {
            inputRefs.current[index + 1]?.focus();
        }
        else {
            // If 6 digits filled, trigger verification
            const fullCode = [...updated].join('');
            if (fullCode.length === 6) {
                handleVerify(fullCode);
            }
        }
    };
    const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Backspace' && !otp[index] && index > 0) {
            inputRefs.current[index - 1]?.focus();
        }
    };
    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault();
        const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
        if (pasteData.length === 6) {
            const splitArr = pasteData.split('');
            setOtp(splitArr);
            inputRefs.current[5]?.focus();
            handleVerify(pasteData);
        }
    };
    const handleVerify = async (codeToVerify?: string) => {
        const fullCode = codeToVerify || otp.join('');
        if (!/^\d{6}$/.test(fullCode)) {
            setErrorMessage('Please enter all 6 digits of the verification code.');
            return;
        }
        if (verificationInFlightRef.current) return;
        verificationInFlightRef.current = true;
        setIsVerifying(true);
        setErrorMessage(null);
        try {
            const res = await apiClient.post('/auth/otp/verify', {
                mobile: normalizeMobile(mobileNumber),
                code: fullCode,
                purpose: 'LOGIN',
                requestedRole: 'CUSTOMER',
            });
            if (!mountedRef.current) return;
            if (res.success && res.data) {
                const { accessToken, refreshToken, user } = res.data;
                await login(accessToken, refreshToken, {
                    id: user.id,
                    mobile: user.mobile || normalizeMobile(mobileNumber),
                    roles: user.roles,
                    status: user.status,
                });
                if (!mountedRef.current) return;
                const profileRes = await apiClient.getProfile<{
                    fullName?: string;
                }>();
                if (!mountedRef.current) return;
                const fullName = profileRes.success ? profileRes.data?.fullName : undefined;
                if (fullName) {
                    await login(accessToken, refreshToken, {
                        id: user.id,
                        mobile: user.mobile || normalizeMobile(mobileNumber),
                        roles: user.roles,
                        status: user.status,
                        fullName,
                    });
                }
                const isNewUser = !fullName;
                onSuccess(isNewUser);
            }
            else {
                if (mountedRef.current) setErrorMessage(getApiErrorMessage(res.error, 'Invalid OTP code. Please check and try again.'));
            }
        }
        catch (err: unknown) {
            if (mountedRef.current) setErrorMessage(getApiErrorMessage(err, 'Error verifying code.'));
        }
        finally {
            verificationInFlightRef.current = false;
            if (mountedRef.current) setIsVerifying(false);
        }
    };
    const handleResendOtp = async () => {
        if (timer > 0 || isResending || isVerifying || verificationInFlightRef.current)
            return;
        setIsResending(true);
        setErrorMessage(null);
        try {
            const res = await apiClient.post<{
                devOtp?: string;
            }>('/auth/otp/send', {
                mobile: normalizeMobile(mobileNumber),
                purpose: 'LOGIN',
            });
            if (!mountedRef.current) return;
            if (res.success) {
                setTimer(30);
                setDevOtp(res.data?.devOtp ?? null);
                setOtp(['', '', '', '', '', '']);
                inputRefs.current[0]?.focus();
            }
            else {
                setErrorMessage(getApiErrorMessage(res.error, 'Failed to resend code.'));
            }
        }
        catch (err: unknown) {
            if (mountedRef.current) setErrorMessage(getApiErrorMessage(err, 'Network error.'));
        }
        finally {
            if (mountedRef.current) setIsResending(false);
        }
    };
    const fillDevOtp = () => {
        if (devOtp && /^\d{6}$/.test(devOtp)) {
            setOtp(devOtp.split(''));
            void handleVerify(devOtp);
        }
    };
    const isFull = otp.every((d) => d !== '');
    const localMobile = normalizeMobile(mobileNumber).replace(/^\+?91/, '');
    const formattedMobile = `${localMobile.slice(0, 5)} ${localMobile.slice(5)}`;
    const configuredChannel = (process.env.NEXT_PUBLIC_OTP_DELIVERY_CHANNEL || 'whatsapp').toLowerCase();
    const deliveryLabel = configuredChannel === 'whatsapp' ? 'WhatsApp' : configuredChannel === 'sms' ? 'SMS' : 'your configured channel';
    return (<section className={`${styles.screen} ${styles.otpScreen} ${isExiting ? styles.otpExiting : ''}`} aria-labelledby="otp-heading">
      <div className={styles.otpBrandHeader} aria-label="ASLI KAATA">
        <Button onClick={handleEdit} className={styles.otpHeaderBack} aria-label="Back to mobile number"><ArrowLeft size={22}/></Button>
        <Image className={styles.otpLogo} src="/auth/Asli_Kaata_App_Logo_Model_2-Photoroom.webp" alt="ASLI KAATA — Real Weight. Real Value." width={2171} height={724} priority />
      </div>
      <div className={`${styles.content} ${styles.otpContent}`}><h1 id="otp-heading">OTP Verification</h1><p className={styles.otpIntro}>We&apos;ve sent a 6-digit verification code to</p><div className={styles.mobileCaption}><strong>+91 {formattedMobile}</strong><Button onClick={handleEdit} className={styles.editMobile} aria-label="Edit mobile number"><Edit2 size={16}/></Button></div>
    {!devOtp && <div className={styles.deliveryInfo}>{configuredChannel === 'whatsapp' ? <span>You&apos;ll receive your OTP on <Image className={styles.whatsappAsset} src="/auth/whatsapp-phone.png" alt="" width={1200} height={1200}/><strong>WhatsApp</strong>.</span> : <span>You&apos;ll receive your OTP via <strong>{deliveryLabel}</strong>.</span>}</div>}
        <div className={styles.otpFields} role="group" aria-label="Six-digit verification code">{otp.map((digit, idx) => <input key={idx} ref={el => { inputRefs.current[idx] = el; }} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete={idx === 0 ? 'one-time-code' : 'off'} maxLength={idx === 0 ? 6 : 1} value={digit} aria-label={'OTP digit ' + (idx + 1)} aria-invalid={!!errorMessage} disabled={isVerifying} data-filled={!!digit} onChange={e => handleChange(idx, e.target.value)} onKeyDown={e => handleKeyDown(idx, e)} onPaste={handlePaste}/>)}</div>
        {/* SMS_PROVIDER=mock: no SMS is sent, so show the OTP that was just generated */}
        {devOtp && (<div className="mt-5 mx-auto max-w-sm p-3 rounded-2xl bg-amber-50 border border-amber-200 text-left space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0"/>
                <span className="truncate">
                  Test OTP: <strong className="font-mono text-sm tracking-widest text-slate-900">{devOtp}</strong>
                </span>
              </div>
              <Button type="button" onClick={fillDevOtp} className="shrink-0 px-2.5 py-1 rounded-lg bg-brand text-white font-bold text-[11px] uppercase tracking-wider hover:bg-[var(--brand-hover)]">
                Fill
              </Button>
            </div>
            <p className="text-[11px] text-amber-800/80 leading-relaxed">
              SMS provider is in mock mode, so no SMS was sent. This code is shown here for testing only.
            </p>
          </div>)}


    {errorMessage && <p role="alert" className={styles.error}>{errorMessage}</p>}<div className={styles.resend}>{timer > 0 ? <p>Resend OTP in <strong>00:{String(timer).padStart(2, '0')}</strong></p> : <Button onClick={handleResendOtp} disabled={isResending || isVerifying} className={styles.textButton}>{isResending ? 'Resending…' : 'Resend OTP'}</Button>}</div>
    <Button onClick={() => handleVerify()} disabled={!isFull || isVerifying} aria-busy={isVerifying} className={`${styles.primary} ${styles.otpPrimary}`}>{isVerifying ? <><Loader2 size={18} className={styles.spinner}/> Verifying Code...</> : <>Verify &amp; Continue <ArrowRight size={20} aria-hidden="true"/></>}</Button></div></section>);
};
