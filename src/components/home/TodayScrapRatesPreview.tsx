"use client";

import React, { useMemo } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { usePickupBooking } from '../../context/PickupBookingContext';
import { CatalogImage } from '../common/CatalogImage';
import { formatPaiseRate } from '../../lib/rate-formatter';
import { catalogRateLabel } from '../../lib/catalog-rate-label';
import { Button, Skeleton } from '../ui';
import styles from './TodayScrapRatesPreview.module.css';

interface TodayScrapRatesPreviewProps {
  onViewAll: () => void;
  onSelectProduct?: (productId: string, categoryId: string) => void;
}

export const TodayScrapRatesPreview: React.FC<TodayScrapRatesPreviewProps> = ({ onViewAll, onSelectProduct }) => {
  const { categories, isCatalogLoading, catalogError, catalogIsStale, catalogUpdatedAt, refreshCatalog } = usePickupBooking();

  const featured = useMemo(() => {
    return categories
      .flatMap((category) => category.products.map((product) => ({ product, category })))
      .filter(({ product }) => catalogRateLabel(product, formatPaiseRate) != null)
      .slice(0, 6);
  }, [categories]);

  const handleSelect = (productId: string, categoryId: string) => {
    if (onSelectProduct) onSelectProduct(productId, categoryId);
    else onViewAll();
  };

  return (
    <section className={styles.section} aria-labelledby="current-scrap-rates-heading">
      <header className={styles.header}>
        <h2 id="current-scrap-rates-heading">Popular Rates</h2>
        <Button type="button" onClick={onViewAll} className={styles.viewAll}>View all <ChevronRight aria-hidden="true" /></Button>
      </header>

      {catalogIsStale && featured.length > 0 && (
        <div className={styles.staleNotice} role="status">
          <span>Showing saved prices{catalogUpdatedAt ? ` · updated ${new Date(catalogUpdatedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : ''}. Live prices are checked when booking.</span>
          <Button type="button" onClick={() => void refreshCatalog(true)} aria-label="Refresh scrap prices"><RefreshCw /></Button>
        </div>
      )}

      {isCatalogLoading && featured.length === 0 ? (
        <div className={styles.grid} role="status" aria-label="Loading scrap prices">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className={styles.skeleton} />)}</div>
      ) : featured.length > 0 ? (
        <div className={styles.grid}>
          {featured.map(({ product, category }) => (
            (() => {
              const rate = catalogRateLabel(product, formatPaiseRate);
              if (!rate) return null;
              const content = <>
              <CatalogImage
                src={product.imageUrl}
                alt=""
                fallbackEmoji={product.emoji || category.emoji}
                width={36}
                height={36}
                className={styles.image}
                imageClassName={styles.imageAsset}
                emojiClassName={styles.fallback}
              />
              <span className={styles.materialName}>{product.name}</span>
              <span className={styles.rate}><strong>{rate.formattedPrice}</strong><small>/{rate.unit}</small></span>
              </>;
              const label = `${product.name}, ${rate.formattedPrice} per ${rate.unit}${product.isSyntheticTestRate ? ', staging test display rate, not available for booking' : product.unit === 'PCS' ? ', information only' : ', view rates or book pickup'}`;
              return product.unit === 'KG' && !product.isSyntheticTestRate ? (
                <button key={product.id} type="button" onClick={() => handleSelect(product.id, category.id)} className={styles.card} aria-label={label}>
                  {content}
                </button>
              ) : (
                <div key={product.id} className={`${styles.card} ${styles.informationalCard}`} role="group" aria-label={label}>
                  {content}
                </div>
              );
            })()
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <p>{catalogError || 'Scrap prices are currently unavailable.'}</p>
          <Button type="button" onClick={() => void refreshCatalog(true)}>Try again</Button>
        </div>
      )}
    </section>
  );
};
