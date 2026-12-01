const fs=require('fs');let p='src/components/catalog/ScrapRatesScreen.tsx',s=fs.readFileSync(p,'utf8');s=s.replace('  areaName: string;','  areaName?: string;\n  /** Informational embedded view never changes booking selections. */\n  informational?: boolean;');s=s.replace('  onBookPickup: (product?', '  onBookPickup?: (product?');s=s.replace('({ initialCategoryId, initialProductId, onBookPickup })','({ initialCategoryId, initialProductId, onBookPickup, informational = false })');s=s.replace('onBookPickup({ id: item.id, categoryId: item.categoryId });','onBookPickup?.({ id: item.id, categoryId: item.categoryId });');s=s.replace('<header className={styles.header}>','{!informational && <header className={styles.header}>').replace('      </header>','      </header>}');
const a=s.indexOf('                {group.items.map((item) => (');const b=s.indexOf('\n              </div>',a);const block=s.slice(a,b);const content=block.slice(block.indexOf('                    <span className={styles.cardTop}>'),block.indexOf('                  </Button>'));
s=s.slice(0,a)+`                {group.items.map((item) => {
                  const content = <>${content}</>;
                  return informational ? <div key={item.id} className={styles.materialCard}>{content}</div> : (
                    <Button type="button" key={item.id} id={\x60scrap-product-\x24{item.id}\x60}
                      onClick={() => handleSelectMaterial(item)}
                      className={\x60\x24{styles.materialCard} \x24{item.id === initialProductId ? styles.selectedMaterial : ''}\x60}
                      aria-label={\x60\x24{item.name}, \x24{item.formattedPrice} per \x24{item.unit}. Schedule pickup\x60}>
                      {content}
                    </Button>
                  );
                })}`+s.slice(b);fs.writeFileSync(p,s);
p='src/components/booking/BookingRatesQuickView.tsx';fs.writeFileSync(p,`"use client";
import { ScrapRatesScreen } from '../catalog/ScrapRatesScreen';

/** Reuse catalog presentation without material-selection or booking actions. */
export function BookingRatesQuickView() {
  return <ScrapRatesScreen informational />;
}
`);
p='src/components/booking/RequestPickupScreen.tsx';s=fs.readFileSync(p,'utf8');s=s.replace("onClick={() => setOverlay('rates')}>Scrap Rates <ArrowRight aria-hidden />","onClick={() => setOverlay('rates')}>Scrap Rates");s=s.replace('{range.label}</button>',"{range.label.trim().toLowerCase() === '250 kg and above' ? '250&Above' : range.label}</button>");s=s.replace('sectionRefs.current.date = node; }} className={styles.section}', 'sectionRefs.current.date = node; }} className={`${styles.section} ${styles.dateSection}`}');fs.writeFileSync(p,s);
