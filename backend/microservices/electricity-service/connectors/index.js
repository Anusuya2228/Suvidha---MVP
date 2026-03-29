// Service connector registry — all 40+ services
// Feature: suvidha-full

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function dueIn(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function deterministicAmount(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return 500 + (hash % 4501);
}

const connectors = {
  // ── UTILITY ──────────────────────────────────────────────────────────────
  electricity: {
    serviceCode: 'ELEC',
    category: 'Utility',
    name: 'Electricity Bill',
    icon: '⚡',
    estimatedTime: '2 min',
    transactionFee: 5,
    fields: [{ name: 'consumerNumber', label: 'Consumer Number', type: 'text', required: true }],
    simulate: (p) => ({
      providerName: 'City Electricity Board',
      billMonth: currentMonth(),
      dueDate: dueIn(15),
      amount: deterministicAmount(p.consumerNumber),
      status: 'pending',
    }),
  },
  water: {
    serviceCode: 'WATR',
    category: 'Utility',
    name: 'Water Bill',
    icon: '💧',
    estimatedTime: '2 min',
    transactionFee: 5,
    fields: [{ name: 'consumerNumber', label: 'Consumer Number', type: 'text', required: true }],
    simulate: (p) => ({
      providerName: 'Municipal Water Authority',
      billMonth: currentMonth(),
      dueDate: dueIn(15),
      amount: deterministicAmount(p.consumerNumber),
      status: 'pending',
    }),
  },
  gas: {
    serviceCode: 'GAS',
    category: 'Utility',
    name: 'Gas Bill',
    icon: '🔥',
    estimatedTime: '2 min',
    transactionFee: 5,
    fields: [{ name: 'consumerNumber', label: 'Consumer Number', type: 'text', required: true }],
    simulate: (p) => ({
      providerName: 'Gas Distribution Corp',
      billMonth: currentMonth(),
      dueDate: dueIn(15),
      amount: deterministicAmount(p.consumerNumber),
      status: 'pending',
    }),
  },
  broadband: {
    serviceCode: 'BRDB',
    category: 'Utility',
    name: 'Broadband Bill',
    icon: '🌐',
    estimatedTime: '2 min',
    transactionFee: 5,
    fields: [{ name: 'accountNumber', label: 'Account Number', type: 'text', required: true }],
    simulate: (p) => ({
      providerName: 'City Broadband Services',
      billMonth: currentMonth(),
      dueDate: dueIn(10),
      amount: 999,
      status: 'pending',
    }),
  },

  // ── SOCIAL WELFARE ────────────────────────────────────────────────────────
  pension: {
    serviceCode: 'PNSN',
    category: 'Social Welfare',
    name: 'Pension Application',
    icon: '👴',
    estimatedTime: '5 min',
    transactionFee: 0,
    fields: [
      { name: 'aadhaarNumber', label: 'Aadhaar Number', type: 'text', required: true },
      { name: 'dateOfBirth', label: 'Date of Birth', type: 'date', required: true },
    ],
    simulate: (p) => ({
      applicationId: `PNSN-${Date.now()}`,
      status: 'submitted',
      message: 'Pension application submitted successfully',
    }),
  },
  cm_relief: {
    serviceCode: 'CMRF',
    category: 'Social Welfare',
    name: 'CM Relief Fund',
    icon: '🏛️',
    estimatedTime: '5 min',
    transactionFee: 0,
    fields: [
      { name: 'aadhaarNumber', label: 'Aadhaar Number', type: 'text', required: true },
      { name: 'reason', label: 'Reason for Application', type: 'textarea', required: true },
    ],
    simulate: (p) => ({
      applicationId: `CMRF-${Date.now()}`,
      status: 'submitted',
      message: 'CM Relief Fund application submitted',
    }),
  },
  subsidy: {
    serviceCode: 'SBDY',
    category: 'Social Welfare',
    name: 'Subsidy Enrollment',
    icon: '💰',
    estimatedTime: '5 min',
    transactionFee: 0,
    fields: [
      { name: 'subsidyType', label: 'Subsidy Type', type: 'select', options: ['LPG', 'Fertilizer', 'Education', 'Housing'], required: true },
      { name: 'aadhaarNumber', label: 'Aadhaar Number', type: 'text', required: true },
    ],
    simulate: (p) => ({
      enrollmentId: `SBDY-${Date.now()}`,
      status: 'submitted',
      subsidyType: p.subsidyType,
    }),
  },
  ration_card: {
    serviceCode: 'RTNC',
    category: 'Social Welfare',
    name: 'Ration Card',
    icon: '🍚',
    estimatedTime: '5 min',
    transactionFee: 0,
    fields: [
      { name: 'familySize', label: 'Family Size', type: 'number', required: true },
      { name: 'address', label: 'Address', type: 'textarea', required: true },
    ],
    simulate: (p) => ({
      applicationId: `RTNC-${Date.now()}`,
      status: 'submitted',
      message: 'Ration card application submitted',
    }),
  },

  // ── TRANSPORT & REGISTRY ──────────────────────────────────────────────────
  driving_license: {
    serviceCode: 'DRVL',
    category: 'Transport',
    name: 'Driving License Renewal',
    icon: '🚗',
    estimatedTime: '3 min',
    transactionFee: 200,
    fields: [
      { name: 'licenseNumber', label: 'License Number', type: 'text', required: true },
      { name: 'expiryDate', label: 'Current Expiry Date', type: 'date', required: true },
    ],
    simulate: (p) => ({
      renewalId: `DRVL-${Date.now()}`,
      newExpiryDate: new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      status: 'submitted',
    }),
  },
  vehicle_registration: {
    serviceCode: 'VHCL',
    category: 'Transport',
    name: 'Vehicle Registration Renewal',
    icon: '🚙',
    estimatedTime: '3 min',
    transactionFee: 500,
    fields: [
      { name: 'vehicleNumber', label: 'Vehicle Number', type: 'text', required: true },
      { name: 'chassisNumber', label: 'Chassis Number', type: 'text', required: true },
    ],
    simulate: (p) => ({
      renewalId: `VHCL-${Date.now()}`,
      status: 'submitted',
      vehicleNumber: p.vehicleNumber,
    }),
  },
  document_registration: {
    serviceCode: 'DOCR',
    category: 'Transport',
    name: 'Document Registration',
    icon: '📄',
    estimatedTime: '10 min',
    transactionFee: 1000,
    fields: [
      { name: 'documentType', label: 'Document Type', type: 'select', options: ['Sale Deed', 'Lease Agreement', 'Power of Attorney', 'Will'], required: true },
      { name: 'propertyValue', label: 'Property Value (₹)', type: 'number', required: true },
    ],
    simulate: (p) => ({
      registrationId: `DOCR-${Date.now()}`,
      status: 'submitted',
      documentType: p.documentType,
    }),
  },

  // ── MUNICIPAL GOVERNANCE ──────────────────────────────────────────────────
  property_tax: {
    serviceCode: 'PRPT',
    category: 'Municipal',
    name: 'Property Tax',
    icon: '🏠',
    estimatedTime: '3 min',
    transactionFee: 10,
    fields: [
      { name: 'propertyId', label: 'Property ID', type: 'text', required: true },
      { name: 'financialYear', label: 'Financial Year', type: 'text', required: true },
    ],
    simulate: (p) => ({
      taxAmount: deterministicAmount(p.propertyId),
      dueDate: dueIn(30),
      propertyId: p.propertyId,
      status: 'pending',
    }),
  },
  birth_certificate: {
    serviceCode: 'BRTH',
    category: 'Municipal',
    name: 'Birth Certificate',
    icon: '👶',
    estimatedTime: '5 min',
    transactionFee: 50,
    fields: [
      { name: 'childName', label: "Child's Name", type: 'text', required: true },
      { name: 'dateOfBirth', label: 'Date of Birth', type: 'date', required: true },
      { name: 'hospitalName', label: 'Hospital Name', type: 'text', required: true },
    ],
    simulate: (p) => ({
      applicationId: `BRTH-${Date.now()}`,
      status: 'submitted',
      message: 'Birth certificate application submitted',
    }),
  },
  death_certificate: {
    serviceCode: 'DETH',
    category: 'Municipal',
    name: 'Death Certificate',
    icon: '📋',
    estimatedTime: '5 min',
    transactionFee: 50,
    fields: [
      { name: 'deceasedName', label: "Deceased's Name", type: 'text', required: true },
      { name: 'dateOfDeath', label: 'Date of Death', type: 'date', required: true },
    ],
    simulate: (p) => ({
      applicationId: `DETH-${Date.now()}`,
      status: 'submitted',
      message: 'Death certificate application submitted',
    }),
  },
  trade_license: {
    serviceCode: 'TRDL',
    category: 'Municipal',
    name: 'Trade License',
    icon: '🏪',
    estimatedTime: '10 min',
    transactionFee: 500,
    fields: [
      { name: 'businessName', label: 'Business Name', type: 'text', required: true },
      { name: 'businessType', label: 'Business Type', type: 'text', required: true },
      { name: 'address', label: 'Business Address', type: 'textarea', required: true },
    ],
    simulate: (p) => ({
      licenseId: `TRDL-${Date.now()}`,
      status: 'submitted',
      businessName: p.businessName,
    }),
  },
  building_permit: {
    serviceCode: 'BLDP',
    category: 'Municipal',
    name: 'Building Permit',
    icon: '🏗️',
    estimatedTime: '10 min',
    transactionFee: 2000,
    fields: [
      { name: 'plotNumber', label: 'Plot Number', type: 'text', required: true },
      { name: 'constructionType', label: 'Construction Type', type: 'select', options: ['Residential', 'Commercial', 'Industrial'], required: true },
    ],
    simulate: (p) => ({
      permitId: `BLDP-${Date.now()}`,
      status: 'submitted',
      plotNumber: p.plotNumber,
    }),
  },

  // ── COMMERCIAL ────────────────────────────────────────────────────────────
  bus_ticket: {
    serviceCode: 'BUST',
    category: 'Commercial',
    name: 'Bus Ticket',
    icon: '🚌',
    estimatedTime: '2 min',
    transactionFee: 10,
    fields: [
      { name: 'from', label: 'From', type: 'text', required: true },
      { name: 'to', label: 'To', type: 'text', required: true },
      { name: 'date', label: 'Travel Date', type: 'date', required: true },
      { name: 'passengers', label: 'Passengers', type: 'number', required: true },
    ],
    simulate: (p) => ({
      bookingId: `BUST-${Date.now()}`,
      pnr: `PNR${Math.random().toString(36).substr(2, 8).toUpperCase()}`,
      status: 'confirmed',
      from: p.from,
      to: p.to,
    }),
  },
  train_ticket: {
    serviceCode: 'TRNT',
    category: 'Commercial',
    name: 'Train Ticket',
    icon: '🚂',
    estimatedTime: '3 min',
    transactionFee: 15,
    fields: [
      { name: 'from', label: 'From Station', type: 'text', required: true },
      { name: 'to', label: 'To Station', type: 'text', required: true },
      { name: 'date', label: 'Travel Date', type: 'date', required: true },
      { name: 'class', label: 'Class', type: 'select', options: ['Sleeper', '3AC', '2AC', '1AC'], required: true },
    ],
    simulate: (p) => ({
      bookingId: `TRNT-${Date.now()}`,
      pnr: `PNR${Math.random().toString(36).substr(2, 8).toUpperCase()}`,
      status: 'confirmed',
      from: p.from,
      to: p.to,
    }),
  },
  flight_ticket: {
    serviceCode: 'FLGT',
    category: 'Commercial',
    name: 'Flight Ticket',
    icon: '✈️',
    estimatedTime: '3 min',
    transactionFee: 50,
    fields: [
      { name: 'from', label: 'From Airport', type: 'text', required: true },
      { name: 'to', label: 'To Airport', type: 'text', required: true },
      { name: 'date', label: 'Travel Date', type: 'date', required: true },
      { name: 'passengers', label: 'Passengers', type: 'number', required: true },
    ],
    simulate: (p) => ({
      bookingId: `FLGT-${Date.now()}`,
      pnr: `PNR${Math.random().toString(36).substr(2, 8).toUpperCase()}`,
      status: 'confirmed',
      from: p.from,
      to: p.to,
    }),
  },
  movie_ticket: {
    serviceCode: 'MVTK',
    category: 'Commercial',
    name: 'Movie Ticket',
    icon: '🎬',
    estimatedTime: '2 min',
    transactionFee: 10,
    fields: [
      { name: 'movieName', label: 'Movie Name', type: 'text', required: true },
      { name: 'theater', label: 'Theater', type: 'text', required: true },
      { name: 'showTime', label: 'Show Time', type: 'text', required: true },
      { name: 'seats', label: 'Number of Seats', type: 'number', required: true },
    ],
    simulate: (p) => ({
      bookingId: `MVTK-${Date.now()}`,
      seats: p.seats,
      status: 'confirmed',
      movieName: p.movieName,
    }),
  },
};

module.exports = connectors;
