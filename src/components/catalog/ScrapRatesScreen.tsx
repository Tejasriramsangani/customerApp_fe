"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PackageOpen, RefreshCw, Search, X } from 'lucide-react';
import { Button, Skeleton } from '../ui';
import { usePickupBooking } from '../../context/PickupBookingContext';
import { CatalogImage } from '../common/CatalogImage';
import { formatPaiseRate } from '../../lib/rate-formatter';
import { catalogRateLabel } from '../../lib/catalog-rate-label';
import styles from './ScrapRatesScreen.module.css';

export interface ScrapRatesScreenProps {
  areaName?: string;
  /** Informational embedded view never changes booking selections. */
  informational?: boolean;
  initialCategoryId?: string | null;
  initialProductId?: string | null;
  /** Stable identity for one intentional Home selection; new object per tap. */
  navigationKey?: object | null;
  onNavigationIntentConsumed?: (key: object | string) => void;
  /** Retained for legacy callers; product cards no longer navigate to booking. */
  onBookPickup?: (product?: { id: string; categoryId: string }) => void;
}

interface ScrapRateItem {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  pricingModel: 'FIXED_PER_KG' | 'FIXED_PER_PIECE' | 'RANGE_PER_PIECE';
  formattedPrice: string;
  unit: string | null;
  rateAvailable: boolean;
  imageUrl: string | null;
  emoji: string;
}

interface CategoryPill {
  id: string;
  label: string;
}

const SEARCH_MATERIALS = ['Copper', 'Iron', 'Newspapers', 'Aluminum', 'Plastic', 'Cardboard', 'Books', 'Clothes', 'Steel', 'Brass'] as const;

export const ScrapRatesScreen: React.FC<ScrapRatesScreenProps> = ({ initialCategoryId, initialProductId, navigationKey, onNavigationIntentConsumed, informational = false }) => {
  const {
    categories,
    isCatalogLoading,
    catalogError,
    catalogIsStale,
    refreshCatalog,
  } = usePickupBooking();

  const [activeCategory, setActiveCategory] = useState(initialCategoryId || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [catalogScrolled, setCatalogScrolled] = useState(false);
  const [highlightedProduct, setHighlightedProduct] = useState<string | null>(null);
  const categoryScrollerRef = useRef<HTMLDivElement>(null);
  const consumedNavigationKey = useRef<object | string | null>(null);
  const pendingNavigationKey = useRef<object | string | null>(null);

  // Map active categories and products from the shared context
  const { rates, categoryPills } = useMemo(() => {
    const mappedRates: ScrapRateItem[] = [];
    const pills: CategoryPill[] = [{ id: 'all', label: 'All' }];

    categories.forEach((category) => {
      if (!category.products || category.products.length === 0) return;

      pills.push({
        id: category.id,
        label: category.name,
      });

      category.products.forEach((product) => {
        const pricingModel = product.pricingModel || 'FIXED_PER_KG';
        const rateLabel = catalogRateLabel({ ...product, pricingModel }, formatPaiseRate);
          const configuredRateLabel = product.hasPublishedRate || product.isSyntheticTestRate ? rateLabel : null;
        mappedRates.push({
          id: product.id,
          name: product.name,
          categoryId: category.id,
          categoryName: category.name,
          pricingModel,
            formattedPrice: configuredRateLabel?.formattedPrice ?? 'Rate unavailable',
            unit: configuredRateLabel?.unit ?? null,
            rateAvailable: configuredRateLabel !== null,
          imageUrl: product.imageUrl,
          emoji: product.emoji || category.emoji || '♻️',
        });
      });
    });

    return { rates: mappedRates, categoryPills: pills };
  }, [categories]);

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const filteredRates = useMemo(() => {
    return rates.filter((item) => {
      const matchesSearch =
        !normalizedQuery ||
        item.name.toLocaleLowerCase().includes(normalizedQuery) ||
        item.categoryName.toLocaleLowerCase().includes(normalizedQuery);
      return matchesSearch;
    });
  }, [rates, normalizedQuery]);

  const groups = useMemo(() => {
    return categoryPills
      .slice(1)
      .map((category) => ({
        ...category,
        items: filteredRates.filter((item) => item.categoryId === category.id),
      }))
      .filter((group) => group.items.length > 0);
  }, [categoryPills, filteredRates]);
  const hasNavigationTarget = filteredRates.some((item) => item.id === initialProductId);

  useEffect(() => {
    const targetKey = navigationKey ?? initialProductId ?? null;
    if (!initialProductId || !targetKey || consumedNavigationKey.current === targetKey || pendingNavigationKey.current === targetKey) return;
    if (!hasNavigationTarget) return;
    let timer: number | undefined;
    let observer: IntersectionObserver | undefined;
    const frame = window.requestAnimationFrame(() => {
      const card = document.getElementById(`scrap-product-${initialProductId}`);
      const catalog = document.getElementById('scrap-catalog-start');
      if (!card || !catalog) return;
      pendingNavigationKey.current = targetKey;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      catalog.scrollTo({ top: card.offsetTop - catalog.offsetTop - (catalog.clientHeight - card.offsetHeight) / 2, behavior: reducedMotion ? 'auto' : 'smooth' });
      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting || consumedNavigationKey.current === targetKey) return;
        observer?.disconnect();
        pendingNavigationKey.current = null;
        consumedNavigationKey.current = targetKey;
        setHighlightedProduct(initialProductId);
        timer = window.setTimeout(() => {
          setHighlightedProduct((current) => current === initialProductId ? null : current);
          onNavigationIntentConsumed?.(targetKey);
        }, reducedMotion ? 0 : 1000);
      }, { root: catalog, threshold: 0.5 });
      observer.observe(card);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      if (timer !== undefined) window.clearTimeout(timer);
      if (pendingNavigationKey.current === targetKey) pendingNavigationKey.current = null;
    };
  }, [hasNavigationTarget, initialCategoryId, initialProductId, navigationKey, onNavigationIntentConsumed]);

  const selectCategory = (categoryId: string) => {
    setActiveCategory(categoryId);
    setSearchQuery('');
    const catalog = document.getElementById('scrap-catalog-start');
    if (!catalog) return;
    if (categoryId === 'all') {
      catalog.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const section = document.getElementById(`category-section-${categoryId}`);
        if (section) catalog.scrollTo({ top: section.offsetTop - 8, behavior: 'smooth' });
      });
    });
  };

  const onCatalogScroll = useCallback((element: HTMLElement) => {
    setCatalogScrolled(element.scrollTop > 2);
    const atBottom = element.clientHeight > 0 && element.scrollHeight - element.scrollTop - element.clientHeight <= 4;
    if (atBottom && groups.length) {
      const lastCategory = groups[groups.length - 1].id;
      setActiveCategory((current) => current === lastCategory ? current : lastCategory);
      return;
    }
    if (element.scrollTop <= 2) {
      setActiveCategory('all');
      return;
    }
    let visibleCategory = 'all';
    for (const group of groups) {
      const section = document.getElementById(`category-section-${group.id}`);
      if (section && section.offsetTop <= element.scrollTop + 30) visibleCategory = group.id;
      else if (section && section.offsetTop > element.scrollTop + 30) break;
    }
    setActiveCategory((current) => current === visibleCategory ? current : visibleCategory);
  }, [groups]);

  useEffect(() => {
    const scroller = categoryScrollerRef.current;
    if (!scroller) return;
    const chip = Array.from(scroller.querySelectorAll<HTMLElement>('[data-category-id]'))
      .find((item) => item.dataset.categoryId === activeCategory);
    if (!chip) return;
    const chipRect = chip.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    const chipLeft = chipRect.left - scrollerRect.left + scroller.scrollLeft;
    const chipRight = chipLeft + chipRect.width;
    const visibleLeft = scroller.scrollLeft;
    const visibleRight = visibleLeft + scroller.clientWidth;
    if (chipLeft >= visibleLeft + 4 && chipRight <= visibleRight - 4) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ left: Math.max(0, chipLeft - (scroller.clientWidth - chip.offsetWidth) / 2), behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [activeCategory, categoryPills]);

  useEffect(() => {
    const catalog = document.getElementById('scrap-catalog-start');
    if (!catalog || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => onCatalogScroll(catalog));
    observer.observe(catalog);
    catalog.querySelectorAll('[data-category-section]').forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [onCatalogScroll, groups]);

  return (
    <section className={`${styles.screen} ${informational ? styles.embedded : ''}`} aria-labelledby={informational ? undefined : 'scrap-rates-heading'} aria-label={informational ? 'Current scrap rates' : undefined}>
      {!informational && <header className={styles.header}>
        <h1 id="scrap-rates-heading">Scrap Rates</h1>
      </header>}

      <div className={styles.body}>
        {catalogIsStale && !isCatalogLoading && rates.length > 0 && (
          <div className={styles.staleNotice} role="status">
            Showing cached rates. Rates will be confirmed when you schedule a pickup.
          </div>
        )}

        <div className={`${styles.controls} ${catalogScrolled ? styles.controlsScrolled : ''}`}>
        <div className={`${styles.searchBox} ${isSearchFocused ? styles.searchFocused : ''}`}>
          <Search size={20} aria-hidden="true" />
          <div className={styles.searchInputWrap}>
            {!searchQuery && !isSearchFocused && (
              <span className={styles.animatedPlaceholder} aria-hidden="true">
                <span className={styles.stationarySearch}>Search for</span>
                <span className={styles.materialRollWindow}>
                  <span className={styles.materialRollTrack}>
                    {SEARCH_MATERIALS.map((material) => <span key={material}>&quot;{material}&quot;</span>)}
                    <span aria-hidden="true">&quot;{SEARCH_MATERIALS[0]}&quot;</span>
                  </span>
                </span>
              </span>
            )}
            <input
              id="scrap-rate-search"
              type="search"
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="Search scrap materials"
              autoComplete="off"
            />
          </div>
          {searchQuery && (
            <Button
              type="button"
              onClick={() => setSearchQuery('')}
              className={styles.clearSearch}
              aria-label="Clear material search"
            >
              <X size={18} />
            </Button>
          )}
        </div>

        <div ref={categoryScrollerRef} className={styles.categoryScroller} aria-label="Scrap categories">
          {categoryPills.map((category) => (
            <Button
              type="button"
              key={category.id}
              data-category-id={category.id}
              aria-pressed={activeCategory === category.id}
              onClick={() => selectCategory(category.id)}
              className={`${styles.categoryChip} ${activeCategory === category.id ? styles.activeChip : ''}`}
            >
              <span>{category.label}</span>
            </Button>
          ))}
        </div>
        </div>

        <div id="scrap-catalog-start" className={styles.catalog} aria-busy={isCatalogLoading} onScroll={(event) => onCatalogScroll(event.currentTarget)}>
          {isCatalogLoading && rates.length === 0 && (
            <div className={styles.loadingGrid} role="status" aria-label="Loading scrap rates">
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <Skeleton key={index} className={styles.cardSkeleton} />
              ))}
            </div>
          )}

          {groups.map((group) => (
            <section key={group.id} id={`category-section-${group.id}`} data-category-section={group.id} className={styles.categorySection} aria-labelledby={`category-${group.id}`}>
              <div className={styles.sectionHeading}>
                <h2 id={`category-${group.id}`}>{group.label}</h2>
              </div>
              <div className={styles.cardGrid}>
                {group.items.map((item) => {
                  return (
                    <article key={item.id}
                      id={!informational ? `scrap-product-${item.id}` : undefined}
                      className={`${styles.materialCard} ${highlightedProduct === item.id ? styles.highlightedCard : ''}`}
                      aria-label={`${item.name}, ${item.formattedPrice}${item.unit ? ` per ${item.unit}` : ''}`}>
                      <span className={styles.cardTop}>
                        <strong>{item.name}</strong>
                      </span>
                      <span className={styles.materialVisual}>
                      <CatalogImage
                        src={item.imageUrl}
                        alt={item.name}
                        fallbackEmoji={item.emoji}
                        width={180}
                        height={120}
                        sizes="(max-width: 389px) 45vw, (max-width: 649px) 30vw, 22vw"
                        emojiClassName={styles.emoji}
                      />
                      </span>
                      <span className={`${styles.price} ${!item.rateAvailable ? styles.priceUnavailable : ''}`}>
                      {item.rateAvailable && item.unit ? <><strong>{item.formattedPrice}</strong><small>/{item.unit}</small></> : item.formattedPrice}
                      </span>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          {!isCatalogLoading && groups.length === 0 && (
            <div className={styles.emptyState}>
              <PackageOpen size={36} aria-hidden="true" />
              <h2>{catalogError || 'No matching materials found'}</h2>
              <p>
                {catalogError
                  ? 'Please check your connection and retry.'
                  : 'Try a different material name or category.'}
              </p>
              {catalogError && (
                <button
                  type="button"
                  onClick={() => void refreshCatalog(true)}
                  className={styles.retryBtn}
                >
                  <RefreshCw size={14} />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
