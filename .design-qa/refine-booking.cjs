const fs=require('fs');const p='src/components/booking/RequestPickupScreen.tsx';let s=fs.readFileSync(p,'utf8');s=s.replace('  Check,\n','');s=s.replace("import { motion } from 'framer-motion';\n",'');s=s.replace("import styles from './RequestPickupScreen.module.css';",`import styles from './RequestPickupScreen.module.css';
import { BookingRatesQuickView } from './BookingRatesQuickView';
import { AddAddressForm } from '../profile/AddAddressForm';
import { useLocationLayerBack } from '../location/LocationReviewDialog';`);
s=s.replace("'categories' | 'products' |", "'categories' |").replace("    products: 'scrap material',\n",'').replace('    products: null,\n','').replace('    toggleProduct,\n','');
s=s.replace("const [addressPickerOpen, setAddressPickerOpen] = useState(false);",`const [overlay, setOverlay] = useState<'closed' | 'address' | 'add' | 'rates'>('closed');
  const [pendingAddress, setPendingAddress] = useState<SavedAddress | null>(null);
  const [addHost, setAddHost] = useState<HTMLDivElement | null>(null);
  useLocationLayerBack(overlay !== 'closed', () => setOverlay('closed'));`);
s=s.replace("  const [invalidFields, setInvalidFields] = useState<MissingField[]>([]);",`  useEffect(() => { if (!validationMessage) return; const timer = setTimeout(() => setValidationMessage(''), 6000); return () => clearTimeout(timer); }, [validationMessage]);`);
s=s.replace("    if (!state.selectedProductIds.length) missing.push('products');\n",'').replace('    setInvalidFields(missing);\n','').replace("setValidationMessage(missing.length ? missingMessage(missing) : '');","setValidationMessage(missing.includes('categories') ? 'Please select at least one scrap category.' : missing.length ? missingMessage(missing) : '');");s=s.replace('        productIds: state.selectedProductIds,\n','');
s=s.replace("  const fieldClass = (field: MissingField) => invalidFields.includes(field) ? styles.invalidSection : '';", "  const openAddresses = () => { setPendingAddress(selectedAddress); setOverlay('address'); };");
s=s.replaceAll(/className=\{`\$\{styles.section\} \$\{fieldClass\('[^']+'\)\}`\}/g,'className={styles.section}');
s=s.replaceAll(/\s*<span className=\{styles.check\}>.*?<\/span>/g,'');
const start=s.indexOf('        {state.selectedCategoryIds.length > 0 && <div');const end=s.indexOf('\n        </section>',start);if(start>=0)s=s.slice(0,start)+s.slice(end);
s=s.replace('<motion.button whileTap={{ scale: .98 }}','<button').replace('</motion.button>','</button>');
s=s.replace('{category.description}',"{category.products.slice(0, 3).map((product) => product.name).join(' · ')}");
s=s.replace('<div className={styles.sectionHeading}><Layers3 aria-hidden /><div><h2>Select Categories</h2><p>Note: We do not take wood and cotton scrap.</p></div></div>',`<div className={styles.headingRow}><div className={styles.sectionHeading}><Layers3 aria-hidden /><div><h2>Select Categories</h2><p>Note: We do not take wood and cotton scrap.</p></div></div><button type="button" className={styles.ratesLink} onClick={() => setOverlay('rates')}>Scrap Rates <ArrowRight aria-hidden /></button></div>`);
s=s.replace(/\n            <select className=\{styles.datePicker\}[\s\S]*?<\/select>/,'');
s=s.replaceAll('setAddressPickerOpen(true)', 'openAddresses()');s=s.replace('className={styles.validation}', 'className={styles.toast}');
s=s.replace('      <div className={styles.scrollArea}>','      <div className={styles.scrollArea} style={overlay !== \'closed\' ? { overflow: \'hidden\' } : undefined} inert={overlay !== \'closed\'}>');
s=s.replace('      {addressPickerOpen && typeof document !== \'undefined\' && (',"      {overlay !== 'closed' && (");
const a=s.indexOf('        <div className={styles.modalBackdrop}>');const b=s.indexOf('\n      )}',a);
s=s.slice(0,a)+`        <div className={styles.modalBackdrop} onClick={() => setOverlay('closed')}>
          <DialogSurface key={overlay} onClose={() => setOverlay('closed')} label={overlay === 'rates' ? 'Scrap Rates' : overlay === 'add' ? 'Add New Address' : 'Select Pickup Address'} className={styles.modal} onClick={(event) => event.stopPropagation()}>
            <div className={styles.modalHeader}><div><h2>{overlay === 'rates' ? 'Scrap Rates' : overlay === 'add' ? 'Add New Address' : 'Select Pickup Address'}</h2>{overlay === 'rates' && <p>Explore current scrap prices by category.</p>}</div><Button onClick={() => setOverlay('closed')} aria-label="Close"><X /></Button></div>
            {overlay === 'rates' ? <BookingRatesQuickView /> : overlay === 'address' ? <>
              <PickupAddressSelector selectedId={pendingAddress ? addressIdOf(pendingAddress) : state.addressId} onSelect={setPendingAddress} onAddNew={() => setOverlay('add')} />
              <button type="button" disabled={!pendingAddress} className={styles.done} onClick={() => { if (pendingAddress) selectAddress(pendingAddress); setOverlay('closed'); }}>Use Selected Address</button>
            </> : <div ref={setAddHost}><AddAddressForm portalContainer={addHost} hideTitle onCancel={() => setOverlay('address')} onSaved={(address) => { setPendingAddress(address); setAddresses((items) => [...items.filter((item) => addressIdOf(item) !== addressIdOf(address)), address]); setOverlay('address'); }} /></div>}
          </DialogSurface>
        </div>`+s.slice(b);
fs.writeFileSync(p,s);
