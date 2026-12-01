"use client";

import React from 'react';
import { usePickupBooking } from '../../context/PickupBookingContext';
import { BookingSuccessStep } from './BookingSuccessStep';
import { RequestPickupScreen } from './RequestPickupScreen';

interface BookingWizardModalProps {
  onClose: () => void;
  onGoToPickups: (pickup?: unknown) => void;
  onGoToHome: () => void;
}

export const BookingWizardModal: React.FC<BookingWizardModalProps> = ({
  onClose,
  onGoToPickups,
  onGoToHome,
}) => {
  const { state, setStep, setConfirmedPickup } = usePickupBooking();

  return (
    <div className="customer-booking-screen w-full">
      <div className="customer-booking-content">
        {state.step !== 5 ? (
          <RequestPickupScreen
            onBack={onClose}
            onSuccess={(bookingData) => {
              setConfirmedPickup(bookingData);
              setStep(5);
            }}
          />
        ) : (
          <BookingSuccessStep
            onGoToPickups={onGoToPickups}
            onGoToHome={onGoToHome}
          />
        )}
      </div>
    </div>
  );
};
