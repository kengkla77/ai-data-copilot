import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  AiLogStatus,
  CopilotMode,
  DatasetStatus,
  InvoiceStatus,
  MessageRole,
  OrderStatus,
  Prisma,
  PrismaClient,
  Role,
} from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Simple deterministic PRNG (Mulberry32) so re-seeding always produces
 * consistent, realistic portfolio analytics data.
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function roundMoney(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}

const CUSTOMERS = [
  { name: "บริษัท สยามเทค โซลูชั่นส์ จำกัด", segment: "Enterprise" },
  { name: "Siam Retail Group Co., Ltd.", segment: "Enterprise" },
  { name: "บริษัท ล้านนา คอมเมิร์ซ จำกัด", segment: "SME" },
  { name: "Andaman Hospitality Group", segment: "Enterprise" },
  { name: "บริษัท อีสาน โลจิสติกส์ จำกัด", segment: "SME" },
  { name: "Chao Phraya Digital Health Co., Ltd.", segment: "Enterprise" },
  { name: "บริษัท บูรพา ออโตเมชั่น จำกัด", segment: "SME" },
  { name: "Bangkok Smart Retail PCL", segment: "Enterprise" },
  { name: "สำนักงานนวัตกรรมดิจิทัลภาคเหนือ", segment: "Government" },
  { name: "Pacific Foods & Beverage Thailand Co., Ltd.", segment: "Enterprise" },
  { name: "บริษัท แปซิฟิก คอนซูเมอร์ เทรดดิ้ง จำกัด", segment: "Retail" },
  { name: "Chiang Mai Coffee Roasters Co., Ltd.", segment: "SME" },
  { name: "บริษัท อันดามัน ทัวริซึม เซอร์วิส จำกัด", segment: "Retail" },
  { name: "Eastern Seaboard Logistics Co., Ltd.", segment: "Enterprise" },
] as const;

const LOCATIONS = [
  { region: "Bangkok", province: "กรุงเทพมหานคร" },
  { region: "Bangkok", province: "กรุงเทพมหานคร" },
  { region: "Bangkok", province: "กรุงเทพมหานคร" },
  { region: "Central", province: "นนทบุรี" },
  { region: "Central", province: "ปทุมธานี" },
  { region: "Central", province: "สมุทรปราการ" },
  { region: "North", province: "เชียงใหม่" },
  { region: "North", province: "เชียงราย" },
  { region: "Northeast", province: "ขอนแก่น" },
  { region: "Northeast", province: "นครราชสีมา" },
  { region: "East", province: "ชลบุรี" },
  { region: "East", province: "ระยอง" },
  { region: "South", province: "ภูเก็ต" },
  { region: "South", province: "สงขลา" },
] as const;

const PRODUCTS = [
  {
    sku: "SAAS-COPILOT-PRO",
    name: "Copilot Analytics Pro (Annual Seat)",
    category: "Cloud SaaS",
    unitPrice: 18500,
    maxQty: 12,
  },
  {
    sku: "SAAS-DATALAKE-ENT",
    name: "Enterprise Data Lake Subscription",
    category: "Cloud SaaS",
    unitPrice: 95000,
    maxQty: 3,
  },
  {
    sku: "HW-EDGE-AI-V3",
    name: "Edge AI Vision Gateway v3",
    category: "AI Hardware",
    unitPrice: 42000,
    maxQty: 6,
  },
  {
    sku: "HW-GPU-RACK-01",
    name: "GPU Inference Workstation Rack",
    category: "AI Hardware",
    unitPrice: 285000,
    maxQty: 2,
  },
  {
    sku: "POS-SMART-PRO",
    name: "Smart Retail POS Terminal Pro (เครื่องคิดเงินอัจฉริยะ)",
    category: "POS Systems",
    unitPrice: 24900,
    maxQty: 15,
  },
  {
    sku: "POS-QR-SCANNER",
    name: "Handheld QR Inventory Scanner",
    category: "POS Systems",
    unitPrice: 8900,
    maxQty: 20,
  },
  {
    sku: "DATA-BI-PACK",
    name: "BI Dashboard & ETL Implementation Pack",
    category: "Data Analytics",
    unitPrice: 120000,
    maxQty: 2,
  },
  {
    sku: "DATA-OCR-TH-EN",
    name: "Thai/EN Document OCR Engine License (ระบบอ่านเอกสารอัตโนมัติ)",
    category: "Data Analytics",
    unitPrice: 68000,
    maxQty: 4,
  },
  {
    sku: "SVC-DBA-CARE24",
    name: "24/7 Cloud Security & DBA Managed Care",
    category: "Managed Services",
    unitPrice: 45000,
    maxQty: 6,
  },
  {
    sku: "SVC-AI-TUNING",
    name: "Quarterly AI Model Tuning Retainer",
    category: "Managed Services",
    unitPrice: 75000,
    maxQty: 4,
  },
] as const;

const PAYMENT_METHODS = [
  "Bank Transfer",
  "Net-30 Invoice",
  "Corporate Credit Card",
  "PromptPay Corporate",
] as const;

const SALES_REPS = [
  "กิตติพงษ์ วัฒนากูล",
  "Pimchanok Thongchai",
  "ธนพล ศรีสุวรรณ",
  "Arisa Kongsawat",
  "วรพล ชัยเจริญ",
] as const;

const ORDER_NOTES = [
  "ต่อสัญญารายปีพร้อมบริการฝึกอบรมทีมงาน",
  "Priority delivery to Bangkok HQ warehouse",
  "ลูกค้าองค์กรขอใบกำกับภาษีเต็มรูปแบบ (VAT 7%)",
  "Bundled with Q4 analytics onboarding workshop",
  "ติดตั้งและทดสอบระบบเรียบร้อยแล้ว",
  null,
  null,
] as const;

interface SeedInvoiceInput {
  invoiceNumber: string;
  vendorName: string;
  vendorTaxId: string;
  customerName: string;
  issueDate: string;
  dueDate: string;
  subtotal: number;
  status: InvoiceStatus;
  lineItems: Array<{ description: string; qty: number; unitPrice: number }>;
  confidenceScore: number;
}

const SAMPLE_INVOICES: SeedInvoiceInput[] = [
  {
    invoiceNumber: "INV-TH-2026-0001",
    vendorName: "บริษัท คลาวด์สยาม อินฟราสตรัคเจอร์ จำกัด",
    vendorTaxId: "0105561098421",
    customerName: "AI Data Copilot Co., Ltd.",
    issueDate: "2026-01-15",
    dueDate: "2026-02-14",
    subtotal: 185000,
    status: InvoiceStatus.PAID,
    lineItems: [
      { description: "Managed MySQL 8.0 HA Cluster (Jan 2026)", qty: 1, unitPrice: 120000 },
      { description: "Private VPC & Backup Snapshot Storage (2TB)", qty: 1, unitPrice: 65000 },
    ],
    confidenceScore: 0.98,
  },
  {
    invoiceNumber: "INV-TH-2026-0002",
    vendorName: "Siam Cyber Defense Co., Ltd.",
    vendorTaxId: "0105559142308",
    customerName: "AI Data Copilot Co., Ltd.",
    issueDate: "2026-02-05",
    dueDate: "2026-03-07",
    subtotal: 92000,
    status: InvoiceStatus.PAID,
    lineItems: [
      { description: "Annual Penetration Test & SQL Injection Audit", qty: 1, unitPrice: 92000 },
    ],
    confidenceScore: 0.97,
  },
  {
    invoiceNumber: "INV-TH-2026-0003",
    vendorName: "บริษัท ล้านนา ฮาร์ดแวร์ ซัพพลาย จำกัด",
    vendorTaxId: "0505562004819",
    customerName: "บริษัท สยามเทค โซลูชั่นส์ จำกัด",
    issueDate: "2026-03-10",
    dueDate: "2026-04-09",
    subtotal: 336000,
    status: InvoiceStatus.PAID,
    lineItems: [
      { description: "Edge AI Vision Gateway v3", qty: 8, unitPrice: 42000 },
    ],
    confidenceScore: 0.96,
  },
  {
    invoiceNumber: "INV-TH-2026-0004",
    vendorName: "Bangkok Office Spaces PCL",
    vendorTaxId: "0107548000291",
    customerName: "AI Data Copilot Co., Ltd.",
    issueDate: "2026-04-01",
    dueDate: "2026-04-15",
    subtotal: 145000,
    status: InvoiceStatus.PAID,
    lineItems: [
      { description: "Silom Grade-A Office Rental (April 2026)", qty: 1, unitPrice: 130000 },
      { description: "Dedicated Fiber Leased Line 1Gbps", qty: 1, unitPrice: 15000 },
    ],
    confidenceScore: 0.99,
  },
  {
    invoiceNumber: "INV-TH-2026-0005",
    vendorName: "บริษัท ไทยดาต้า อีทีแอล เซอร์วิส จำกัด",
    vendorTaxId: "0105564077125",
    customerName: "Siam Retail Group Co., Ltd.",
    issueDate: "2026-05-18",
    dueDate: "2026-06-17",
    subtotal: 240000,
    status: InvoiceStatus.PAID,
    lineItems: [
      { description: "POS Sales Pipeline Integration (12 Branches)", qty: 2, unitPrice: 120000 },
    ],
    confidenceScore: 0.95,
  },
  {
    invoiceNumber: "INV-TH-2026-0006",
    vendorName: "APAC AI Compute Partners Pte. Ltd.",
    vendorTaxId: "0993000451822",
    customerName: "AI Data Copilot Co., Ltd.",
    issueDate: "2026-06-22",
    dueDate: "2026-07-22",
    subtotal: 410000,
    status: InvoiceStatus.OVERDUE,
    lineItems: [
      { description: "Reserved GPU Inference Nodes (Q2 Usage)", qty: 2, unitPrice: 205000 },
    ],
    confidenceScore: 0.94,
  },
  {
    invoiceNumber: "INV-TH-2026-0007",
    vendorName: "บริษัท บูรพา คอนซัลติ้ง แอนด์ ออดิท จำกัด",
    vendorTaxId: "0205560019344",
    customerName: "AI Data Copilot Co., Ltd.",
    issueDate: "2026-07-12",
    dueDate: "2026-08-11",
    subtotal: 68000,
    status: InvoiceStatus.PAID,
    lineItems: [
      { description: "PDPA Compliance & Tax Accounting Advisory (Q3)", qty: 1, unitPrice: 68000 },
    ],
    confidenceScore: 0.97,
  },
  {
    invoiceNumber: "INV-TH-2026-0008",
    vendorName: "Andaman Network Systems Co., Ltd.",
    vendorTaxId: "0835558006712",
    customerName: "Andaman Hospitality Group",
    issueDate: "2026-08-19",
    dueDate: "2026-09-18",
    subtotal: 199200,
    status: InvoiceStatus.OVERDUE,
    lineItems: [
      { description: "Smart Retail POS Terminal Pro", qty: 8, unitPrice: 24900 },
    ],
    confidenceScore: 0.96,
  },
  {
    invoiceNumber: "INV-TH-2026-0009",
    vendorName: "บริษัท สยาม ดิจิทัล เอเจนซี่ จำกัด",
    vendorTaxId: "0105563112098",
    customerName: "AI Data Copilot Co., Ltd.",
    issueDate: "2026-09-25",
    dueDate: "2026-10-25",
    subtotal: 115000,
    status: InvoiceStatus.OVERDUE,
    lineItems: [
      { description: "B2B Lead Generation & Thai Product Localization", qty: 1, unitPrice: 115000 },
    ],
    confidenceScore: 0.95,
  },
  {
    invoiceNumber: "INV-TH-2026-0010",
    vendorName: "Chao Phraya Cloud Telecom Co., Ltd.",
    vendorTaxId: "0105557088431",
    customerName: "Chao Phraya Digital Health Co., Ltd.",
    issueDate: "2026-10-14",
    dueDate: "2026-11-13",
    subtotal: 136000,
    status: InvoiceStatus.PAID,
    lineItems: [
      { description: "Thai/EN Document OCR Engine License (2 Sites)", qty: 2, unitPrice: 68000 },
    ],
    confidenceScore: 0.98,
  },
  {
    invoiceNumber: "INV-TH-2026-0011",
    vendorName: "บริษัท อีสาน โลจิสติกส์ โซลูชั่นส์ จำกัด",
    vendorTaxId: "0405561005217",
    customerName: "Pacific Foods & Beverage Thailand Co., Ltd.",
    issueDate: "2026-11-08",
    dueDate: "2026-12-20",
    subtotal: 178000,
    status: InvoiceStatus.ISSUED,
    lineItems: [
      { description: "Handheld QR Inventory Scanner (20 Units)", qty: 20, unitPrice: 8900 },
    ],
    confidenceScore: 0.97,
  },
  {
    invoiceNumber: "INV-TH-2026-0012",
    vendorName: "Siam Enterprise Training Academy",
    vendorTaxId: "0105565033910",
    customerName: "Bangkok Smart Retail PCL",
    issueDate: "2026-12-01",
    dueDate: "2026-12-31",
    subtotal: 75000,
    status: InvoiceStatus.DRAFT,
    lineItems: [
      { description: "Executive AI Copilot & Data Literacy Workshop", qty: 1, unitPrice: 75000 },
    ],
    confidenceScore: 0.93,
  },
];

async function main() {
  console.log("Seeding AI Data & Document Copilot database...");

  // 1. Seed Users (ADMIN + DEMO_USER)
  const adminPasswordHash = await bcrypt.hash("Admin@2026!", 10);
  const demoPasswordHash = await bcrypt.hash("Demo@2026!", 10);

  const adminUser = await prisma.user.upsert({
    where: { email: "admin@copilot.demo" },
    update: {
      name: "Somchai Pattana (Admin)",
      role: Role.ADMIN,
      isActive: true,
    },
    create: {
      email: "admin@copilot.demo",
      name: "Somchai Pattana (Admin)",
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      isActive: true,
    },
  });

  const demoUser = await prisma.user.upsert({
    where: { email: "demo@copilot.demo" },
    update: {
      name: "Nattapong Srisai (Demo Analyst)",
      role: Role.DEMO_USER,
      isActive: true,
    },
    create: {
      email: "demo@copilot.demo",
      name: "Nattapong Srisai (Demo Analyst)",
      passwordHash: demoPasswordHash,
      role: Role.DEMO_USER,
      isActive: true,
    },
  });

  // 2. Seed Datasets (idempotent via fixed deterministic IDs)
  const datasetThailand = await prisma.dataset.upsert({
    where: { id: "ds_thailand_sales_fy2526" },
    update: {
      name: "FY2025-2026 Thailand Regional Sales",
      status: DatasetStatus.READY,
    },
    create: {
      id: "ds_thailand_sales_fy2526",
      name: "FY2025-2026 Thailand Regional Sales",
      description:
        "ยอดขายสินค้าและบริการดิจิทัลทั่วประเทศไทย (B2B & Retail) แยกตามภูมิภาค จังหวัด และกลุ่มลูกค้า ปี 2025-2026",
      sourceFileName: "thailand_regional_sales_2025_2026.csv",
      rowCount: 80,
      status: DatasetStatus.READY,
      uploadedById: adminUser.id,
    },
  });

  const datasetEnterprise = await prisma.dataset.upsert({
    where: { id: "ds_enterprise_b2b_2026" },
    update: {
      name: "Enterprise B2B Cloud & AI Hardware Orders",
      status: DatasetStatus.READY,
    },
    create: {
      id: "ds_enterprise_b2b_2026",
      name: "Enterprise B2B Cloud & AI Hardware Orders",
      description:
        "High-value enterprise SaaS, GPU hardware, and managed analytics contracts across Thailand.",
      sourceFileName: "enterprise_b2b_orders_2026.csv",
      rowCount: 40,
      status: DatasetStatus.READY,
      uploadedById: demoUser.id,
    },
  });

  // 3. Seed 120 Realistic Thai/English Sales Records (idempotent via upsert on orderCode)
  const rng = createSeededRandom(20261206);
  const startDateMs = new Date("2025-01-05T02:00:00.000Z").getTime();
  const endDateMs = new Date("2026-11-30T10:00:00.000Z").getTime();

  const salesRows: Prisma.SalesRecordCreateManyInput[] = [];

  for (let index = 1; index <= 120; index += 1) {
    const isEnterpriseDataset = index > 80;
    const datasetId = isEnterpriseDataset
      ? datasetEnterprise.id
      : datasetThailand.id;

    const customer = pick(rng, CUSTOMERS);
    const location = pick(rng, LOCATIONS);
    const product = pick(rng, PRODUCTS);
    const quantity = Math.max(1, Math.floor(rng() * product.maxQty) + 1);
    const gross = product.unitPrice * quantity;

    // 35% of orders receive a 5%–12% B2B volume discount
    const discountRate = rng() < 0.35 ? 0.05 + rng() * 0.07 : 0;
    const discountValue = Math.round(gross * discountRate);
    const netTotal = gross - discountValue;

    const statusRoll = rng();
    let orderStatus: OrderStatus = OrderStatus.COMPLETED;
    if (statusRoll > 0.95) {
      orderStatus = OrderStatus.REFUNDED;
    } else if (statusRoll > 0.89) {
      orderStatus = OrderStatus.CANCELLED;
    } else if (statusRoll > 0.8) {
      orderStatus = OrderStatus.PENDING;
    }

    const orderTimestamp =
      startDateMs + Math.floor(rng() * (endDateMs - startDateMs));
    const orderDate = new Date(orderTimestamp);
    const yearTag = orderDate.getUTCFullYear();
    const orderCode = `ORD-${yearTag}-${String(index).padStart(4, "0")}`;

    salesRows.push({
      datasetId,
      orderCode,
      orderDate,
      customerName: customer.name,
      customerSegment: customer.segment,
      region: location.region,
      province: location.province,
      productSku: product.sku,
      productName: product.name,
      category: product.category,
      quantity,
      unitPrice: roundMoney(product.unitPrice),
      discountAmount: roundMoney(discountValue),
      totalAmount: roundMoney(netTotal),
      currency: "THB",
      paymentMethod: pick(rng, PAYMENT_METHODS),
      orderStatus,
      salesRep: pick(rng, SALES_REPS),
      notes: pick(rng, ORDER_NOTES),
    });
  }

  await prisma.salesRecord.createMany({
    data: salesRows,
    skipDuplicates: true,
  });

  // Sync accurate dataset row counts
  const [thCount, entCount] = await Promise.all([
    prisma.salesRecord.count({ where: { datasetId: datasetThailand.id } }),
    prisma.salesRecord.count({ where: { datasetId: datasetEnterprise.id } }),
  ]);

  await Promise.all([
    prisma.dataset.update({
      where: { id: datasetThailand.id },
      data: { rowCount: thCount },
    }),
    prisma.dataset.update({
      where: { id: datasetEnterprise.id },
      data: { rowCount: entCount },
    }),
  ]);

  // 4. Seed 12 Realistic Thai/English Invoice Documents (7% Thailand VAT)
  for (const inv of SAMPLE_INVOICES) {
    const vatAmount = Number((inv.subtotal * 0.07).toFixed(2));
    const totalAmount = Number((inv.subtotal + vatAmount).toFixed(2));

    const rawText = [
      `ใบกำกับภาษี / TAX INVOICE`,
      `เลขที่เอกสาร / Invoice No: ${inv.invoiceNumber}`,
      `ผู้ขาย / Vendor: ${inv.vendorName} (Tax ID: ${inv.vendorTaxId})`,
      `ผู้ซื้อ / Customer: ${inv.customerName}`,
      `วันที่ออกเอกสาร / Issue Date: ${inv.issueDate} | ครบกำหนด / Due Date: ${inv.dueDate}`,
      `รายการ / Line Items:`,
      ...inv.lineItems.map(
        (item, idx) =>
          `  ${idx + 1}. ${item.description} x ${item.qty} @ ${item.unitPrice.toLocaleString("en-US")} THB`
      ),
      `มูลค่าก่อนภาษี / Subtotal: ${inv.subtotal.toLocaleString("en-US")} THB`,
      `ภาษีมูลค่าเพิ่ม 7% / VAT (7%): ${vatAmount.toLocaleString("en-US")} THB`,
      `ยอดรวมสุทธิ / Grand Total: ${totalAmount.toLocaleString("en-US")} THB`,
    ].join("\n");

    await prisma.invoiceDocument.upsert({
      where: { invoiceNumber: inv.invoiceNumber },
      update: {
        status: inv.status,
        subtotal: roundMoney(inv.subtotal),
        vatAmount: roundMoney(vatAmount),
        totalAmount: roundMoney(totalAmount),
        rawText,
        extractedJson: {
          invoiceNumber: inv.invoiceNumber,
          vendorName: inv.vendorName,
          vendorTaxId: inv.vendorTaxId,
          customerName: inv.customerName,
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          currency: "THB",
          vatRate: 0.07,
          subtotal: inv.subtotal,
          vatAmount,
          totalAmount,
          lineItems: inv.lineItems,
        },
        confidenceScore: inv.confidenceScore,
      },
      create: {
        invoiceNumber: inv.invoiceNumber,
        vendorName: inv.vendorName,
        vendorTaxId: inv.vendorTaxId,
        customerName: inv.customerName,
        issueDate: new Date(`${inv.issueDate}T00:00:00.000Z`),
        dueDate: new Date(`${inv.dueDate}T00:00:00.000Z`),
        subtotal: roundMoney(inv.subtotal),
        vatAmount: roundMoney(vatAmount),
        totalAmount: roundMoney(totalAmount),
        currency: "THB",
        status: inv.status,
        fileUrl: `/uploads/invoices/${inv.invoiceNumber.toLowerCase()}.pdf`,
        rawText,
        extractedJson: {
          invoiceNumber: inv.invoiceNumber,
          vendorName: inv.vendorName,
          vendorTaxId: inv.vendorTaxId,
          customerName: inv.customerName,
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          currency: "THB",
          vatRate: 0.07,
          subtotal: inv.subtotal,
          vatAmount,
          totalAmount,
          lineItems: inv.lineItems,
        },
        confidenceScore: inv.confidenceScore,
        uploadedById: adminUser.id,
      },
    });
  }

  // 5. Seed Sample Chat Sessions, Messages & AI Usage Logs
  const sessionSql = await prisma.chatSession.upsert({
    where: { id: "sess_demo_regional_sales" },
    update: {
      title: "สรุปยอดขายแยกตามภูมิภาคปี 2026",
    },
    create: {
      id: "sess_demo_regional_sales",
      userId: demoUser.id,
      title: "สรุปยอดขายแยกตามภูมิภาคปี 2026",
      mode: CopilotMode.DATA_SQL,
    },
  });

  const sessionInvoice = await prisma.chatSession.upsert({
    where: { id: "sess_demo_overdue_invoices" },
    update: {
      title: "Overdue Vendor Invoices & VAT Exposure",
    },
    create: {
      id: "sess_demo_overdue_invoices",
      userId: adminUser.id,
      title: "Overdue Vendor Invoices & VAT Exposure",
      mode: CopilotMode.DOCUMENT_QA,
    },
  });

  const existingMsgCount = await prisma.chatMessage.count({
    where: { sessionId: { in: [sessionSql.id, sessionInvoice.id] } },
  });

  if (existingMsgCount === 0) {
    await prisma.chatMessage.createMany({
      data: [
        {
          sessionId: sessionSql.id,
          role: MessageRole.USER,
          content:
            "สรุปยอดขายรวมแยกตามภูมิภาคสำหรับออเดอร์ที่สำเร็จ (COMPLETED) พร้อมจำนวนคำสั่งซื้อ",
        },
        {
          sessionId: sessionSql.id,
          role: MessageRole.ASSISTANT,
          content:
            "สรุปยอดขายสุทธิจากคำสั่งซื้อสถานะ COMPLETED แยกตามภูมิภาคทั่วประเทศไทย โดยกรุงเทพมหานครและภาคกลางมียอดคำสั่งซื้อสูงสุดตามสัดส่วนลูกค้า Enterprise และ SME",
          generatedSql:
            "SELECT region, COUNT(*) AS order_count, SUM(total_amount) AS net_revenue_thb FROM sales_records WHERE order_status = 'COMPLETED' GROUP BY region ORDER BY net_revenue_thb DESC LIMIT 100",
          queryResultMeta: {
            rowCount: 6,
            columns: ["region", "order_count", "net_revenue_thb"],
            executionTimeMs: 14,
          },
        },
        {
          sessionId: sessionInvoice.id,
          role: MessageRole.USER,
          content:
            "Which vendor invoices are currently OVERDUE, and what is the total THB exposure including 7% VAT?",
        },
        {
          sessionId: sessionInvoice.id,
          role: MessageRole.ASSISTANT,
          content:
            "There are 3 overdue vendor invoices (INV-TH-2026-0006, INV-TH-2026-0008, INV-TH-2026-0009) totaling 774,894.00 THB including 7% VAT.",
          generatedSql:
            "SELECT invoice_number, vendor_name, due_date, total_amount FROM invoice_documents WHERE status = 'OVERDUE' ORDER BY due_date ASC LIMIT 100",
          queryResultMeta: {
            rowCount: 3,
            columns: ["invoice_number", "vendor_name", "due_date", "total_amount"],
            executionTimeMs: 9,
          },
          citations: [
            { invoiceNumber: "INV-TH-2026-0006", vendorName: "APAC AI Compute Partners Pte. Ltd." },
            { invoiceNumber: "INV-TH-2026-0008", vendorName: "Andaman Network Systems Co., Ltd." },
            { invoiceNumber: "INV-TH-2026-0009", vendorName: "บริษัท สยาม ดิจิทัล เอเจนซี่ จำกัด" },
          ],
        },
      ],
    });
  }

  const existingLogCount = await prisma.aiUsageLog.count();
  if (existingLogCount === 0) {
    await prisma.aiUsageLog.createMany({
      data: [
        {
          userId: demoUser.id,
          sessionId: sessionSql.id,
          feature: "text_to_sql",
          provider: "google-gemini",
          model: "gemini-3.5-flash-lite",
          promptTokens: 1240,
          completionTokens: 318,
          totalTokens: 1558,
          cost: new Prisma.Decimal("0.002123"),
          latency: 842,
          status: AiLogStatus.SUCCESS,
        },
        {
          userId: adminUser.id,
          sessionId: sessionInvoice.id,
          feature: "document_qa",
          provider: "google-gemini",
          model: "gemini-3.5-flash-lite",
          promptTokens: 2150,
          completionTokens: 412,
          totalTokens: 2562,
          cost: new Prisma.Decimal("0.003158"),
          latency: 1125,
          status: AiLogStatus.SUCCESS,
        },
        {
          userId: adminUser.id,
          sessionId: null,
          feature: "invoice_extraction",
          provider: "google-gemini",
          model: "gemini-3.5-flash-lite",
          promptTokens: 1680,
          completionTokens: 520,
          totalTokens: 2200,
          cost: new Prisma.Decimal("0.003210"),
          latency: 1390,
          status: AiLogStatus.SUCCESS,
        },
      ],
    });
  }

  console.log("Seed completed successfully:", {
    users: 2,
    datasets: 2,
    salesRecords: thCount + entCount,
    invoices: SAMPLE_INVOICES.length,
    chatSessions: 2,
  });
}

main()
  .catch((error) => {
    console.error("Failed to seed database:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
