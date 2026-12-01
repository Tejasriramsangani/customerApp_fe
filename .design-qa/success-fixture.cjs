const fs=require('fs');const p='src/lib/ui-preview-data.ts';let s=fs.readFileSync(p,'utf8').replace('  let nextId = 10;','  let nextId = 10;\n  const pickups: Record<string, any> = {};');s=s.replace("    if (path.startsWith('/auth/')) return fail();", "    if (path.startsWith('/auth/')) return fail();");const at="    if (path === '/customer/profile')";s=s.replace(at,`    if (path === '/customer/pickups/request' && method === 'POST') {
      const id = String(nextId++).padStart(24, '0');
      const pickup = { _id: id, pickupCode: 'PREVIEW-' + id.slice(-3), ...body, categories: body.categoryIds,
        addressSnapshot: addresses.find(a => a._id === body.addressId), timeSlotSnapshot: slots.find(s => s._id === body.timeSlotId),
        estimatedWeightSnapshot: { displayLabel: '1–10 kg' }, preparation: { tools: body.tools || [], remarks: body.remarks || '' }, status: 'SCHEDULED' };
      pickups[id] = pickup; return ok(pickup);
    }
    const preparationMatch = path.match(/^\\/customer\\/pickups\\/([^/]+)\\/preparation$/);
    if (preparationMatch && method === 'PATCH') {
      const pickup = pickups[preparationMatch[1]]; if (!pickup) return fail();
      pickup.preparation = { ...pickup.preparation, ...body }; return ok(pickup);
    }
`+at);fs.writeFileSync(p,s);
