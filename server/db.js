import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './auth.js';

export function createDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      ingredients TEXT NOT NULL DEFAULT '',
      spice_level TEXT NOT NULL DEFAULT 'Medium',
      image_url TEXT NOT NULL DEFAULT '',
      variants_json TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      in_stock INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      city TEXT NOT NULL,
      pincode TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      shipping_fee INTEGER NOT NULL,
      total_amount INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending',
      razorpay_order_id TEXT DEFAULT '',
      razorpay_payment_id TEXT DEFAULT '',
      order_status TEXT NOT NULL DEFAULT 'placed',
      notifications_dispatched INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      order_number TEXT NOT NULL DEFAULT '',
      channel TEXT NOT NULL,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      status TEXT NOT NULL,
      provider_response TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      jti TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureColumn(db, 'orders', 'notifications_dispatched', 'INTEGER NOT NULL DEFAULT 0');
  seedDefaults(db);
  return db;
}

function ensureColumn(db, table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function seedDefaults(db) {
  const defaultPassword = process.env.ADMIN_PASSWORD || 'AmmaPantry@2026';
  const ownerEmail = (process.env.OWNER_EMAIL || 'owner@ammapantry.in').toLowerCase();

  const defaultSettings = {
    store_name: "Amma's Pantry",
    tagline: 'Handcrafted Podis, Sun-Cured Pachadis & Traditional Kitchen Treasures',
    owner_phone: process.env.OWNER_PHONE || '+919876543210',
    owner_email: ownerEmail,
    free_shipping_above: '799',
    shipping_fee: '60',
  };

  const upsertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    upsertSetting.run(k, String(v));
  }

  // Seed initial owner account if no admin users exist
  const adminCount = db.prepare('SELECT COUNT(*) AS count FROM admin_users').get();
  if (adminCount.count === 0) {
    db.prepare(
      `INSERT INTO admin_users (email, name, role, password_hash, is_active)
       VALUES (?, ?, 'owner', ?, 1)`
    ).run(ownerEmail, 'Store Owner', hashPassword(defaultPassword));
  }

  const requestedPodis = [
    {
      name: 'Idly Karam',
      slug: 'idly-karam',
      category: 'Podis',
      description:
        'Classic Andhra-style stone-ground Idly Karam roasted with urad dal, chana dal, Guntur red chillies, sesame, and garlic. Delicious with hot idlis, dosa, and melted ghee.',
      ingredients: 'Urad dal, Chana dal, Guntur red chillies, White sesame seeds, Garlic, Curry leaves, Cumin, Crystal salt',
      spice_level: 'Spicy',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Idli_podi.jpg?width=800',
      variants: [
        { weight: '100g', price: 120 },
        { weight: '250g', price: 270 },
        { weight: '500g', price: 510 },
      ],
      is_featured: 1,
    },
    {
      name: 'Munagaku Karam',
      slug: 'munagaku-karam',
      category: 'Podis',
      description:
        'Nutrient-rich shade-dried drumstick (moringa) leaves slow-roasted with lentils, cumin, garlic, and red chillies. Wholesome, earthy, and great with hot steamed rice & ghee.',
      ingredients: 'Fresh moringa (Munagaku) leaves, Urad dal, Chana dal, Red chillies, Garlic, Cumin, Tamarind, Salt',
      spice_level: 'Medium',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Moringa_leaves_powder.jpg?width=800',
      variants: [
        { weight: '100g', price: 140 },
        { weight: '250g', price: 310 },
        { weight: '500g', price: 580 },
      ],
      is_featured: 1,
    },
    {
      name: 'Karivepaku Podi',
      slug: 'karivepaku-podi',
      category: 'Podis',
      description:
        'Aromatic farm-fresh curry leaves dry-roasted with black peppercorns, coriander seeds, lentils, and tamarind for an authentic homemade Karivepaku Podi.',
      ingredients: 'Fresh curry leaves (Karivepaku), Urad dal, Coriander seeds, Black pepper, Red chillies, Tamarind, Garlic, Salt',
      spice_level: 'Medium',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Ghee_Podi_Idli_-_Murugan_Idli_Shop,_Chennai_-_TamilNadu_-_PXL0246.jpg?width=800',
      variants: [
        { weight: '100g', price: 130 },
        { weight: '250g', price: 290 },
        { weight: '500g', price: 540 },
      ],
      is_featured: 1,
    },
    {
      name: 'Palli Karam Podi',
      slug: 'palli-karam-podi',
      category: 'Podis',
      description:
        'Crunchy slow-roasted groundnuts (peanuts) coarsely pounded with Guntur chillies, cumin, and roasted garlic. Irresistible with hot rice, dosa, and uttapam.',
      ingredients: 'Roasted peanuts (Palli), Guntur red chillies, Garlic cloves, Cumin seeds, Tamarind, Curry leaves, Salt',
      spice_level: 'Spicy',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Chutney_Powder_(Chutney_Pudi).jpg?width=800',
      variants: [
        { weight: '100g', price: 130 },
        { weight: '250g', price: 280 },
        { weight: '500g', price: 530 },
      ],
      is_featured: 1,
    },
    {
      name: 'Kobbari Velluli Karam',
      slug: 'kobbari-velluli-karam',
      category: 'Podis',
      description:
        'Fragrant sun-dried coconut (endu kobbari) blended with spicy red chillies, cumin, and generous crushed garlic pods. Rich, aromatic, and timeless.',
      ingredients: 'Dry coconut (Kobbari), Garlic (Velluli), Red chillies, Roasted chana dal, Cumin seeds, Crystal salt',
      spice_level: 'Medium',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Coconut_Peanut_chutney.jpg?width=800',
      variants: [
        { weight: '100g', price: 140 },
        { weight: '250g', price: 320 },
        { weight: '500g', price: 600 },
      ],
      is_featured: 1,
    },
  ];

  const ensurePodi = db.prepare(`
    INSERT OR IGNORE INTO products (name, slug, category, description, ingredients, spice_level, image_url, variants_json, is_featured, in_stock)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  for (const p of requestedPodis) {
    ensurePodi.run(
      p.name,
      p.slug,
      p.category,
      p.description,
      p.ingredients,
      p.spice_level,
      p.image_url,
      JSON.stringify(p.variants),
      p.is_featured
    );
  }

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (countRow.count > requestedPodis.length) return;

  const seedProducts = [
    {
      name: 'Kandi / Paruppu Podi (Dal Rice Powder)',
      slug: 'kandi-paruppu-podi',
      category: 'Podis',
      description:
        'Nutty, comforting roasted toor dal and moong dal powder seasoned with cumin, garlic, and mild pepper. A classic first-bite staple with hot rice and pure cow ghee.',
      ingredients: 'Toor dal, Moong dal, Chana dal, Cumin, Black pepper, Garlic, Hing, Salt',
      spice_level: 'Mild',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Avalose_Podi_%E0%B4%85%E0%B4%B5%E0%B4%B2%E0%B5%8B%E0%B4%B8%E0%B5%8D_%E0%B4%AA%E0%B5%8A%E0%B4%9F%E0%B4%BF.JPG?width=800',
      variants: [
        { weight: '100g', price: 110 },
        { weight: '250g', price: 250 },
        { weight: '500g', price: 470 },
      ],
      is_featured: 1,
    },
    {
      name: 'Andhra Avakaya (Raw Mango Pachadi)',
      slug: 'andhra-avakaya-mango-pachadi',
      category: 'Pachadis',
      description:
        'Authentic sun-matured raw Jalalu mango chunks tossed in freshly milled mustard powder, Guntur chilli, fenugreek, garlic, and cold-pressed sesame oil.',
      ingredients: 'Raw mango cubes, Mustard powder, Guntur red chilli powder, Cold-pressed sesame oil, Garlic cloves, Fenugreek, Turmeric, Sea salt',
      spice_level: 'Spicy',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Andhra_avakaya.jpg?width=800',
      variants: [
        { weight: '250g', price: 240 },
        { weight: '500g', price: 450 },
        { weight: '1kg', price: 850 },
      ],
      is_featured: 1,
    },
    {
      name: 'Gongura Pachadi (Tangy Sorrel Pickle)',
      slug: 'gongura-pachadi-garlic',
      category: 'Pachadis',
      description:
        'Hand-picked red-stemmed Gongura leaves slow-simmered with roasted coriander, red chillies, and whole garlic tempering. Unmistakably tangy and rich.',
      ingredients: 'Red sorrel (Gongura) leaves, Cold-pressed groundnut oil, Garlic, Dry red chillies, Mustard seeds, Fenugreek, Cumin, Salt',
      spice_level: 'Spicy',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Gongura_Pickle_with_Garlic.jpg?width=800',
      variants: [
        { weight: '250g', price: 230 },
        { weight: '500g', price: 430 },
        { weight: '1kg', price: 820 },
      ],
      is_featured: 1,
    },
    {
      name: 'Sun-Cured Nimmakaya (Lemon Pachadi)',
      slug: 'nimmakaya-lemon-pachadi',
      category: 'Pachadis',
      description:
        'Zero-oil cured juicy lemons aged in natural lemon juice and rock salt, then tempered with aromatic chilli and roasted fenugreek spice.',
      ingredients: 'Farm lemons, Rock salt, Turmeric, Red chilli powder, Roasted fenugreek powder, Sesame oil, Mustard seeds',
      spice_level: 'Medium',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Lemon_Pickle_Homemade_Telangana-001.jpg?width=800',
      variants: [
        { weight: '250g', price: 190 },
        { weight: '500g', price: 360 },
        { weight: '1kg', price: 690 },
      ],
      is_featured: 0,
    },
    {
      name: 'Tomato Niluva Pachadi',
      slug: 'tomato-niluva-pachadi',
      category: 'Pachadis',
      description:
        'Vine-ripened country tomatoes cooked down with aged tamarind, garlic, and fragrant curry-leaf tempering. Brilliant with dosa, chapati, and curd rice.',
      ingredients: 'Country tomatoes, Tamarind, Red chillies, Garlic, Curry leaves, Sesame oil, Fenugreek, Hing, Salt',
      spice_level: 'Medium',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Tomato_Chutney.jpg?width=800',
      variants: [
        { weight: '250g', price: 210 },
        { weight: '500g', price: 390 },
        { weight: '1kg', price: 750 },
      ],
      is_featured: 0,
    },
    {
      name: 'Hand-Twisted Kai Murukku',
      slug: 'hand-twisted-kai-murukku',
      category: 'Snacks & Sweets',
      description:
        'Crisp, spiral-twisted traditional rice flour and urad dal murukku laced with toasted cumin and butter. Fried fresh in small batches.',
      ingredients: 'Raw rice flour, Roasted urad dal flour, White butter, Cumin seeds, Sesame seeds, Hing, Cold-pressed oil, Salt',
      spice_level: 'Mild',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Traditional_Murukku,_a_must_have_for_festivals_such_as_Deepavali.jpg?width=800',
      variants: [
        { weight: '250g', price: 180 },
        { weight: '500g', price: 340 },
      ],
      is_featured: 1,
    },
    {
      name: 'Pure Cow Ghee Mysore Pak',
      slug: 'pure-cow-ghee-mysore-pak',
      category: 'Snacks & Sweets',
      description:
        'Melt-in-the-mouth golden Mysore Pak crafted with fragrant roasted gram flour and generous pours of pure A2 cow ghee.',
      ingredients: 'Besan (gram flour), Pure cow ghee, Cane sugar, Cardamom',
      spice_level: 'None',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/A_view_of_Mysore_pa.jpg?width=800',
      variants: [
        { weight: '250g', price: 260 },
        { weight: '500g', price: 490 },
      ],
      is_featured: 0,
    },
    {
      name: 'Roasted Besan Ghee Laddu',
      slug: 'roasted-besan-ghee-laddu',
      category: 'Snacks & Sweets',
      description:
        'Slow-roasted chickpea flour rolled by hand with pure ghee, organic jaggery-sugar blend, crushed cardamom, and golden cashews.',
      ingredients: 'Coarse besan, Pure cow ghee, Sugar, Roasted cashews, Green cardamom',
      spice_level: 'None',
      image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Besan_ladoo.jpg?width=800',
      variants: [
        { weight: '250g', price: 240 },
        { weight: '500g', price: 460 },
      ],
      is_featured: 0,
    },
  ];

  const insert = db.prepare(`
    INSERT INTO products (name, slug, category, description, ingredients, spice_level, image_url, variants_json, is_featured, in_stock)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  for (const p of seedProducts) {
    insert.run(
      p.name,
      p.slug,
      p.category,
      p.description,
      p.ingredients,
      p.spice_level,
      p.image_url,
      JSON.stringify(p.variants),
      p.is_featured
    );
  }
}

export function getSettingsMap(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

export function formatProduct(row) {
  if (!row) return null;
  let variants = [];
  try {
    variants = JSON.parse(row.variants_json);
  } catch {
    variants = [];
  }
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    description: row.description,
    ingredients: row.ingredients,
    spice_level: row.spice_level,
    image_url: row.image_url,
    variants,
    is_featured: Boolean(row.is_featured),
    in_stock: Boolean(row.in_stock),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function formatOrder(row) {
  if (!row) return null;
  let items = [];
  try {
    items = JSON.parse(row.items_json);
  } catch {
    items = [];
  }
  return {
    id: row.id,
    order_number: row.order_number,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    customer_email: row.customer_email,
    shipping_address: row.shipping_address,
    city: row.city,
    pincode: row.pincode,
    notes: row.notes,
    items,
    subtotal: row.subtotal,
    shipping_fee: row.shipping_fee,
    total_amount: row.total_amount,
    payment_method: row.payment_method,
    payment_status: row.payment_status,
    razorpay_order_id: row.razorpay_order_id,
    razorpay_payment_id: row.razorpay_payment_id,
    order_status: row.order_status,
    notifications_dispatched: Boolean(row.notifications_dispatched),
    created_at: row.created_at,
  };
}

export function recordAuditLog(db, { actor, action, target = '', details = {}, ipAddress = '' }) {
  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    actor?.id ?? null,
    actor?.email || 'system',
    actor?.role || 'system',
    action,
    String(target),
    JSON.stringify(details || {}),
    String(ipAddress || '')
  );
}
