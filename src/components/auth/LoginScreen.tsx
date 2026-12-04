"use client";
import { Button } from '../ui';
import { AuthIllustration } from './AuthIllustration';
import styles from './Authentication.module.css';
import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowRight, Loader2 } from 'lucide-react';
import { apiClient, getApiErrorMessage, normalizeMobile } from '../../lib/api-client';
interface LoginScreenProps {
    onBack?: () => void;
    initialMobileNumber?: string;
    focusMobileOnMount?: boolean;
    sessionMessage?: string | null;
    /** devOtp is only present when the backend runs with SMS_PROVIDER=mock (no SMS is sent). */
    onOtpSent: (mobileNumber: string, devOtp?: string) => void;
}
export const LoginScreen: React.FC<LoginScreenProps> = ({ onOtpSent, initialMobileNumber = '', focusMobileOnMount = false, sessionMessage }) => {
    const [mobileNumber, setMobileNumber] = useState(() => normalizeMobile(initialMobileNumber).replace(/^\+?91/, ''));
    const [isLoading, setIsLoading] = useState(false);
    const [isTransitioning, setIsTransitioning] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const mobileInputRef = useRef<HTMLInputElement | null>(null);
    const transitionTimerRef = useRef<number | null>(null);
    const isValidNumber = /^[6-9]\d{9}$/.test(mobileNumber.trim());
    useEffect(() => {
        if (focusMobileOnMount)
            requestAnimationFrame(() => mobileInputRef.current?.focus());
    }, [focusMobileOnMount]);
    useEffect(() => () => {
        if (transitionTimerRef.current !== null)
            window.clearTimeout(transitionTimerRef.current);
    }, []);
    const handleSendOtp = async (e?: React.FormEvent) => {
        if (e)
            e.preventDefault();
        if (!isValidNumber) {
            setErrorMessage('Please enter a valid 10-digit Indian mobile number');
            return;
        }
        setIsLoading(true);
        setErrorMessage(null);
        try {
            const res = await apiClient.post<{
                devOtp?: string;
            }>('/auth/otp/send', {
                mobile: normalizeMobile(mobileNumber),
                purpose: 'LOGIN',
            });
            if (res.success) {
                setIsTransitioning(true);
                const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                transitionTimerRef.current = window.setTimeout(() => {
                    onOtpSent(normalizeMobile(mobileNumber), res.data?.devOtp);
                }, reduceMotion ? 0 : 390);
            }
            else {
                setErrorMessage(getApiErrorMessage(res.error, 'Failed to send verification code. Please try again.'));
            }
        }
        catch (err: unknown) {
            setErrorMessage(getApiErrorMessage(err, 'Network error while sending OTP.'));
        }
        finally {
            setIsLoading(false);
        }
    };
    return (<section className={`${styles.screen} ${styles.loginScreen} ${isTransitioning ? styles.loginExiting : ''}`} aria-labelledby="login-heading" aria-busy={isTransitioning}>
    <div className={styles.loginTop}>
      <AuthIllustration kind="login"/>
      <div className={styles.loginBrand}>
        <Image className={styles.loginLogo} src="/auth/Asli_Kaata_App_Logo_Model_2-Photoroom.webp" alt="ASLI KAATA — Real Weight. Real Value." width={2171} height={724} priority />
      </div>
    </div>
      <div className={styles.loginFormSection}><h1 id="login-heading">Log in or sign up</h1><p>Book scrap pickups and get fair value at your doorstep.</p>
    <form onSubmit={handleSendOtp} className={`${styles.form} ${styles.loginForm}`} autoComplete="off" data-np-autofill="off" data-lpignore="true"><label htmlFor="customer-mobile">Mobile number</label><div className={styles.inputShell}><span className={styles.country}>+91</span>
    <input ref={mobileInputRef} id="customer-mobile" name="customer-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} data-np-autofill="off" data-lpignore="true" data-1p-ignore data-bwignore value={mobileNumber} onChange={e => { const val = e.target.value.replace(/\D/g, ''); if (val.length <= 10)
        setMobileNumber(val); if (errorMessage)
      setErrorMessage(null); }} placeholder="Enter mobile number" aria-invalid={!!errorMessage}/>
    <Button type="button" className={styles.clear} aria-label="Clear mobile number" aria-hidden={!mobileNumber} tabIndex={mobileNumber ? 0 : -1} disabled={!mobileNumber} onClick={() => setMobileNumber('')}>&times;</Button></div>
    {(errorMessage || sessionMessage) && <p role="alert" className={styles.error}>{errorMessage || sessionMessage}</p>}
    <Button type="submit" disabled={!isValidNumber || isLoading || isTransitioning} aria-busy={isLoading || isTransitioning} className={styles.primary}>{isLoading ? <><Loader2 size={18} className={styles.spinner}/> Sending Code...</> : <>Continue <ArrowRight size={20} aria-hidden="true"/></>}</Button>
    <p className={styles.legal}>By continuing, you agree to our <span>Terms &amp; Conditions</span> and <span>Privacy Policy</span>.</p></form></div>
    </section>);
};
