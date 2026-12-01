"use client";

import { Button } from '../ui';
import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, RefreshCw, AlertCircle } from 'lucide-react';
import { usePickupBooking } from '../../context/PickupBookingContext';
import { CatalogImage } from '../common/CatalogImage';
import { formatPaiseRate } from '../../lib/rate-formatter';

interface CategoryStepProps {
  onBack: () => void;
  onNext: () => void;
}

export const CategoryStep: React.FC<CategoryStepProps> = ({ onBack, onNext }) => {
  const { state, categories, isCatalogLoading, catalogError, toggleCategory, toggleProduct, refreshCatalog } =
    usePickupBooking();

  const isAnySelected = state.selectedCategoryIds.length > 0;

  return (
    <div className="customer-booking-step flex flex-col justify-between ">
      <div className="customer-booking-step-body">
        <div className="mb-5">
          <h2 className="text-2xl font-bold text-slate-900 leading-tight">
            What type of scrap do you have?
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            You can select multiple categories for a single doorstep pickup.
          </p>
        </div>

        {isCatalogLoading && categories.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
            <RefreshCw className="w-6 h-6 animate-spin text-emerald-700" />
            <p className="text-xs font-medium uppercase tracking-wider">Loading scrap categories…</p>
          </div>
        ) : categories.length === 0 ? (
          <div className="py-10 px-4 rounded-3xl border border-amber-200 bg-amber-50/80 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
            <p className="text-sm font-medium text-slate-800">No scrap categories available</p>
            <p className="text-xs text-slate-500">
              {catalogError || 'Please retry or check that the catalog is seeded on the server.'}
            </p>
            <Button
              type="button"
              onClick={() => refreshCatalog()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pb-6">
            {categories.map((cat) => {
              const isSelected = state.selectedCategoryIds.includes(cat.id);
              return (
                <React.Fragment key={cat.id}>
                <motion.div
                  whileTap={{ scale: 0.96 }}
                  onClick={() => toggleCategory(cat.id)}
                  className={`p-4 rounded-3xl border-2 cursor-pointer transition-all flex flex-col justify-between relative shadow-xs ${
                    isSelected
                      ? 'border-brand bg-emerald-50/70 shadow-sm ring-1 ring-brand'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 flex items-center justify-center overflow-hidden">
                      <CatalogImage
                        src={cat.iconUrl}
                        alt=""
                        fallbackEmoji={cat.emoji}
                        width={40}
                        height={40}
                        emojiClassName="text-3xl"
                        imageClassName="object-contain w-full h-full"
                      />
                    </div>
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-brand text-white'
                          : 'border-2 border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                  </div>

                  <div>
                    <h3 className={`text-sm font-extrabold ${isSelected ? 'text-brand' : 'text-slate-900'}`}>
                      {cat.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                      {cat.description}
                    </p>
                    {cat.startingRatePerKgPaise != null && (
                      <p className="text-[11px] font-medium text-brand mt-1.5">
                        From {formatPaiseRate(cat.startingRatePerKgPaise)}
                        <span className="text-[11px] font-semibold text-slate-500">/kg</span>
                      </p>
                    )}
                  </div>
                </motion.div>

                {isSelected && <div className="col-span-2 -mt-2 rounded-2xl border border-emerald-100 bg-white p-3">
                  <div className="grid gap-2">
                    {cat.products.map((product) => {
                      const picked = state.selectedProductIds.includes(product.id);
                      const piecePricingUnavailable = product.unit === 'PCS';
                      const price = !product.hasPublishedRate ? 'Rate unavailable' : product.pricingModel === 'FIXED_PER_KG' ? `${formatPaiseRate(product.ratePerKgPaise)}/kg`
                        : product.pricingModel === 'FIXED_PER_PIECE' ? `${formatPaiseRate(product.ratePerPiecePaise || 0)}/piece`
                        : `${formatPaiseRate(product.minimumPerPiecePaise || 0)}–${formatPaiseRate(product.maximumPerPiecePaise || 0)}/piece`;
                      const unavailable = piecePricingUnavailable || !product.hasPublishedRate;
                      return <button type="button" key={product.id} disabled={unavailable} onClick={() => toggleProduct(product.id, cat.id)} aria-disabled={unavailable} title={piecePricingUnavailable ? 'Piece collection is not enabled for operational pickups yet.' : !product.hasPublishedRate ? 'This product is unavailable until a rate is published.' : undefined} className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 text-left ${unavailable ? 'cursor-not-allowed opacity-60' : ''} ${picked ? 'border-brand bg-emerald-50' : 'border-slate-200'}`}>
                        <CatalogImage src={product.imageUrl} alt="" fallbackEmoji={product.emoji} width={36} height={36} imageClassName="h-9 w-9 rounded object-contain" />
                        <span className="grid min-w-0 flex-1"><span className="truncate text-xs font-semibold">{product.name}</span>{product.description && <span className="truncate text-[10px] font-normal text-slate-500">{product.description}</span>}</span><span className="whitespace-nowrap text-[10px] text-brand">{price}</span>{picked && <Check className="h-4 w-4 text-brand" />}
                      </button>;
                    })}
                  </div>
                  <p className="mt-2 text-[10px] text-slate-500">Current published prices are shown. Piece-priced collection remains unavailable until its pickup, settlement and inventory safeguards are enabled.</p>
                </div>}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      <div className="customer-booking-actions pt-4 border-t border-slate-200/80">
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={onNext}
          disabled={!isAnySelected}
          className={`w-full py-4 rounded-2xl font-bold text-sm shadow-xl flex items-center justify-center gap-2 transition-all ${
            isAnySelected
              ? 'bg-brand text-white  hover:bg-[var(--brand-hover)]'
              : 'bg-slate-200 text-slate-400 shadow-none cursor-not-allowed'
          }`}
        >
          <span>Continue</span>
          <ArrowRight className="w-4 h-4 stroke-[2.5]" />
        </motion.button>
        <Button type="button" className="sr-only" onClick={onBack}>
          Back
        </Button>
      </div>
    </div>
  );
};
