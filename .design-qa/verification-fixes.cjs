const fs=require('fs');let p='customerApp_fe/src/components/booking/RequestPickupScreen.tsx',s=fs.readFileSync(p,'utf8').replace('        addressId: state.addressId,','        addressId: state.addressId,\n        pickupSize: state.pickupSize,');fs.writeFileSync(p,s);
p='aslikaata_be/src/modules/pickups/dto/pickup.dto.ts';s=fs.readFileSync(p,'utf8').replace('  ArrayMaxSize,','  ArrayMaxSize,\n  IsIn,\n  MaxLength,');s=s.replaceAll('  remarks?: string;', '  @MaxLength(300)\n  remarks?: string;').replaceAll('  tools?: string[];', "  @IsIn(['Cutting Tools', 'Ladder', 'Rope / Ties', 'Trolley', 'Gloves'], { each: true })\n  @ArrayMaxSize(5)\n  tools?: string[];");fs.writeFileSync(p,s);
p='aslikaata_be/src/modules/pickups/pickups.service.ts';s=fs.readFileSync(p,'utf8');const a=s.indexOf('    const pickup = await this.pickupModel.findOne',s.indexOf('  async updatePreparation(')),b=s.indexOf('\n  async reschedulePickup',a);s=s.slice(0,a)+`    if (!isValidObjectId(pickupId)) throw new BadRequestException('Invalid pickup ID');
    const allowedTools = ['Cutting Tools', 'Ladder', 'Rope / Ties', 'Trolley', 'Gloves'];
    if (dto.tools !== undefined && (!Array.isArray(dto.tools) || dto.tools.length > 5 || dto.tools.some(tool => !allowedTools.includes(tool)))) throw new BadRequestException('Invalid pickup requirements');
    if (dto.remarks !== undefined && (typeof dto.remarks !== 'string' || dto.remarks.length > 300)) throw new BadRequestException('Remarks must be at most 300 characters');
    const update = async (session?: any) => {
      const query = this.pickupModel.findOne({ _id: pickupId, customerId });
      const pickup = await (session ? query.session(session) : query);
      if (!pickup) throw new NotFoundException('Pickup not found');
      if (![PickupStatus.REQUESTED, PickupStatus.SCHEDULED, PickupStatus.ASSIGNED, PickupStatus.ON_THE_WAY, PickupStatus.ARRIVED, PickupStatus.VERIFIED].includes(pickup.status)) throw new BadRequestException('Pickup instructions can no longer be changed');
      const before = { tools: [...(pickup.preparation?.tools || [])], remarks: pickup.preparation?.remarks || '' };
      if (!pickup.preparation) pickup.preparation = { tools: [], remarks: '' };
      if (dto.tools !== undefined) pickup.preparation.tools = Array.from(new Set(dto.tools));
      if (dto.remarks !== undefined) pickup.preparation.remarks = dto.remarks;
      if (dto.photoUrls?.length) {
        if (pickup.photos.length + dto.photoUrls.length > MAX_PICKUP_PHOTOS || !dto.photoUrls.every(isTrustedPhotoUrl)) throw new BadRequestException('Invalid pickup photos');
        pickup.photos.push(...dto.photoUrls.map(fileUrl => ({ fileUrl, uploadedAt: new Date() })));
      }
      await pickup.save(session ? { session } : undefined);
      if (this.pickupEventModel && (JSON.stringify(before) !== JSON.stringify(pickup.preparation) || dto.photoUrls?.length)) {
        await this.pickupEventModel.create([{
          pickupId: pickup._id.toString(), eventType: 'PREPARATION_UPDATED', fromStatus: pickup.status, toStatus: pickup.status,
          actor: { userId: customerId, role: UserRole.CUSTOMER }, payload: { before, after: { tools: [...pickup.preparation.tools], remarks: pickup.preparation.remarks } },
        }], session ? { session } : {});
      }
      return pickup;
    };
    return this.transactionRunner ? this.transactionRunner.runInTransaction(session => update(session)) : update();
  }
`+s.slice(b);fs.writeFileSync(p,s);
p='customerApp_fe/src/components/booking/BookingSuccessStep.tsx';s=fs.readFileSync(p,'utf8').replace('<textarea value={remarks}', '<textarea maxLength={300} value={remarks}');fs.writeFileSync(p,s);
