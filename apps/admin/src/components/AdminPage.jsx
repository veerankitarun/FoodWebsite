import React, { useEffect, useState } from 'react';
import {
  Lock,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Package,
  ShoppingCart,
  Bell,
  Settings,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Users,
  History,
  UserPlus,
  KeyRound,
} from 'lucide-react';
import {
  apiRequest,
  FALLBACK_FOOD_SVG,
  formatINR,
} from '../../../../packages/shared/api.js';
import AdminProductModal from './AdminProductModal.jsx';

const ORDER_STATUSES = [
  'placed',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
];

export default function AdminPage({ storefrontUrl }) {
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('owner@ammapantry.in');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [settings, setSettings] = useState(null);
  const [teamUsers, setTeamUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [newStaff, setNewStaff] = useState({
    name: '',
    email: '',
    role: 'staff',
    password: '',
  });
  const [staffMessage, setStaffMessage] = useState('');
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
  });
  const [saveMessage, setSaveMessage] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);
  const [showProductModal, setShowProductModal] = useState(false);

  const checkSession = async () => {
    setAuthChecking(true);
    try {
      const res = await apiRequest('/api/admin/session');
      setUser(res.authenticated ? res.user : null);
      if (res.authenticated && res.user) {
        await loadDashboardData(res.user.role);
      }
    } finally {
      setAuthChecking(false);
    }
  };

  const loadDashboardData = async (role) => {
    const requests = [
      apiRequest('/api/admin/products'),
      apiRequest('/api/admin/orders'),
    ];
    if (role === 'owner' || role === 'manager') {
      requests.push(apiRequest('/api/admin/notifications'));
    }
    if (role === 'owner') {
      requests.push(
        apiRequest('/api/admin/settings'),
        apiRequest('/api/admin/users'),
        apiRequest('/api/admin/audit-logs')
      );
    }

    const results = await Promise.all(requests);
    setProducts(results[0]);
    setOrders(results[1]);
    if (role === 'owner' || role === 'manager') {
      setNotifications(results[2] || []);
    }
    if (role === 'owner') {
      setSettings(results[3]);
      setTeamUsers(results[4] || []);
      setAuditLogs(results[5] || []);
    }
  };

  useEffect(() => {
    checkSession();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiRequest('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setPassword('');
      setUser(res.user);
      await loadDashboardData(res.user.role);
    } catch (err) {
      setLoginError(err.message);
    }
  };

  const handleLogout = async () => {
    await apiRequest('/api/admin/logout', { method: 'POST' });
    setUser(null);
  };

  const handleRevokeOtherSessions = async () => {
    const res = await apiRequest('/api/admin/sessions/revoke-others', {
      method: 'POST',
    });
    setSaveMessage(
      `Revoked ${res.revokedCount} other active session(s) immediately.`
    );
    if (user?.role === 'owner') await loadDashboardData('owner');
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    await apiRequest(`/api/admin/products/${id}`, { method: 'DELETE' });
    await loadDashboardData(user.role);
  };

  const handleOrderStatusChange = async (orderId, order_status) => {
    await apiRequest(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ order_status }),
    });
    await loadDashboardData(user.role);
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    setStaffMessage('');
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(newStaff),
      });
      setNewStaff({ name: '', email: '', role: 'staff', password: '' });
      setStaffMessage('Team member added.');
      await loadDashboardData(user.role);
    } catch (err) {
      setStaffMessage(`Error: ${err.message}`);
    }
  };

  const handleToggleUserActive = async (targetUser) => {
    await apiRequest(`/api/admin/users/${targetUser.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !targetUser.is_active }),
    });
    await loadDashboardData(user.role);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaveMessage('');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...settings,
          ...(passwordForm.new_password ? passwordForm : {}),
        }),
      });
      setPasswordForm({ current_password: '', new_password: '' });
      setSaveMessage('Settings saved successfully.');
      await loadDashboardData(user.role);
    } catch (err) {
      setSaveMessage(`Error: ${err.message}`);
    }
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFBF5]">
        <div className="text-sm font-medium text-[#6B4F3A]">
          Verifying admin session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFBF5] p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#EADBC8] bg-white p-8 shadow-xl">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF2EC] text-[#B43B1B]">
              <Lock className="h-6 w-6" />
            </div>
            <a
              href={storefrontUrl}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B4F3A] hover:text-[#B43B1B]"
            >
              View Storefront <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <h1 className="font-display text-2xl font-bold text-[#2A1C12]">
            Isolated Admin Portal
          </h1>
          <p className="mt-1 text-sm text-[#6B4F3A]">
            Separate admin origin with RBAC roles, revocable DB sessions,
            scrypt password hashing, and audit logging.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            {loginError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {loginError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                Staff Email
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@ammapantry.in"
                className="w-full rounded-xl border border-[#EADBC8] px-4 py-3 text-sm outline-none focus:border-[#B43B1B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                Password
              </label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl border border-[#EADBC8] px-4 py-3 text-sm outline-none focus:border-[#B43B1B]"
              />
              <p className="mt-1.5 text-[11px] text-[#8C6D56]">
                Default dev credentials: <code>owner@ammapantry.in</code> /{' '}
                <code>AmmaPantry@2026</code>
              </p>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#B43B1B] py-3 text-sm font-bold text-white shadow hover:bg-[#932D12]"
            >
              Sign In to Admin Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  const canManageProducts = user.role === 'owner' || user.role === 'manager';
  const isOwner = user.role === 'owner';

  const tabs = [
    { id: 'products', label: `Products (${products.length})`, icon: Package },
    { id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingCart },
  ];
  if (canManageProducts) {
    tabs.push({
      id: 'notifications',
      label: `SMS & Email (${notifications.length})`,
      icon: Bell,
    });
  }
  if (isOwner) {
    tabs.push({ id: 'team', label: `Team & Audit (${auditLogs.length})`, icon: Users });
    tabs.push({ id: 'settings', label: 'Settings & Security', icon: Settings });
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5]">
      <header className="sticky top-0 z-30 border-b border-[#EADBC8] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-xl font-bold text-[#2A1C12]">
              Kitchen Admin Portal
            </h1>
            <span className="rounded-full bg-[#FFF2EC] px-2.5 py-0.5 text-xs font-bold uppercase text-[#B43B1B]">
              {user.role}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden text-xs text-[#6B4F3A] sm:inline">
              {user.email}
            </span>
            <a
              href={storefrontUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EADBC8] px-3 py-2 text-xs font-semibold text-[#5A3D28] hover:bg-[#FFF7ED]"
            >
              Storefront <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EADBC8] px-3.5 py-2 text-xs font-semibold text-[#5A3D28] hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-6 flex flex-wrap gap-2">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#B43B1B] text-white shadow-sm'
                    : 'border border-[#EADBC8] bg-white text-[#5A3D28] hover:bg-[#FFF7ED]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Products Tab */}
        {tab === 'products' && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm text-[#6B4F3A]">
                {canManageProducts
                  ? 'Upload food photos, edit pack weights & ₹ pricing, or toggle stock.'
                  : 'View catalog items and pricing (staff read-only).'}
              </p>
              {canManageProducts && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setShowProductModal(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B43B1B] px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-[#932D12]"
                >
                  <Plus className="h-4 w-4" /> Add Food Item
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#EADBC8] bg-white"
                >
                  <div className="relative aspect-[16/10] bg-[#F7EDE0]">
                    <img
                      src={p.image_url || FALLBACK_FOOD_SVG}
                      alt={p.name}
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_FOOD_SVG;
                      }}
                      className="h-full w-full object-cover"
                    />
                    <span
                      className={`absolute right-3 top-3 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        p.in_stock
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-200 text-stone-700'
                      }`}
                    >
                      {p.in_stock ? 'In Stock' : 'Hidden'}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="text-xs font-semibold text-[#8C6D56]">
                      {p.category} · {p.spice_level}
                    </div>
                    <h3 className="mt-0.5 font-display text-lg font-bold text-[#2A1C12]">
                      {p.name}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {p.variants.map((v) => (
                        <span
                          key={v.weight}
                          className="rounded-lg bg-[#FFF7ED] px-2 py-1 text-xs font-semibold text-[#5A3D28]"
                        >
                          {v.weight}: {formatINR(v.price)}
                        </span>
                      ))}
                    </div>
                    {canManageProducts && (
                      <div className="mt-auto flex gap-2 pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(p);
                            setShowProductModal(true);
                          }}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#EADBC8] py-2 text-xs font-bold text-[#2A1C12] hover:bg-[#FFF7ED]"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          className="inline-flex items-center justify-center rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Orders Tab */}
        {tab === 'orders' && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-[#EADBC8] bg-white p-10 text-center text-sm text-[#6B4F3A]">
                No orders placed yet. Place an order from the storefront to see it here.
              </div>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  className="rounded-2xl border border-[#EADBC8] bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4EAE0] pb-3">
                    <div>
                      <span className="font-display text-lg font-bold text-[#2A1C12]">
                        #{o.order_number}
                      </span>
                      <span className="ml-3 text-xs text-[#8C6D56]">
                        {o.created_at}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase ${
                          o.payment_status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {o.payment_method} · {o.payment_status}
                      </span>
                      <select
                        value={o.order_status}
                        onChange={(e) =>
                          handleOrderStatusChange(o.id, e.target.value)
                        }
                        className="rounded-xl border border-[#EADBC8] bg-[#FFFBF5] px-3 py-1.5 text-xs font-bold capitalize"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
                    <div className="text-[#4E3727]">
                      <div className="font-bold">{o.customer_name}</div>
                      <div>
                        {o.customer_phone} · {o.customer_email}
                      </div>
                      <div className="mt-1 text-xs text-[#6B4F3A]">
                        {o.shipping_address}, {o.city} - {o.pincode}
                      </div>
                    </div>
                    <div>
                      <div className="space-y-1 text-xs text-[#4E3727]">
                        {o.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between">
                            <span>
                              {item.name} ({item.weight}) × {item.quantity}
                            </span>
                            <span className="font-semibold">
                              {formatINR(item.line_total)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex justify-between border-t border-[#F4EAE0] pt-2 font-bold text-[#2A1C12]">
                        <span>Total</span>
                        <span>{formatINR(o.total_amount)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Notifications Log Tab */}
        {tab === 'notifications' && (
          <div className="space-y-3">
            {notifications.length === 0 ? (
              <div className="rounded-2xl border border-[#EADBC8] bg-white p-10 text-center text-sm text-[#6B4F3A]">
                No SMS or Email alerts triggered yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="rounded-2xl border border-[#EADBC8] bg-white p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#FFF2EC] px-2.5 py-0.5 text-xs font-bold uppercase text-[#B43B1B]">
                        {n.channel}
                      </span>
                      <span className="font-semibold text-[#2A1C12]">
                        To: {n.recipient}
                      </span>
                      {n.order_number && (
                        <span className="text-xs text-[#8C6D56]">
                          (Order #{n.order_number})
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                        n.status === 'sent'
                          ? 'bg-emerald-100 text-emerald-800'
                          : n.status === 'simulated'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {n.status}
                    </span>
                  </div>
                  <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-[#FFFBF5] p-3 font-sans text-xs text-[#4E3727]">
                    {n.message}
                  </pre>
                  <div className="mt-1.5 text-[11px] text-[#8C6D56]">
                    {n.provider_response} · {n.created_at}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Team & Audit Logs Tab (Owner Only) */}
        {tab === 'team' && isOwner && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-[#EADBC8] bg-white p-5">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#B43B1B]" />
                <h3 className="font-display text-lg font-bold text-[#2A1C12]">
                  Staff & Role Access (RBAC)
                </h3>
              </div>

              {staffMessage && (
                <div className="rounded-xl bg-[#FFF7ED] px-3 py-2 text-xs font-semibold text-[#5A3D28]">
                  {staffMessage}
                </div>
              )}

              <form onSubmit={handleCreateStaff} className="grid gap-2.5 sm:grid-cols-2">
                <input
                  required
                  type="text"
                  placeholder="Staff Name"
                  value={newStaff.name}
                  onChange={(e) =>
                    setNewStaff((s) => ({ ...s, name: e.target.value }))
                  }
                  className="rounded-xl border border-[#EADBC8] px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="staff@ammapantry.in"
                  value={newStaff.email}
                  onChange={(e) =>
                    setNewStaff((s) => ({ ...s, email: e.target.value }))
                  }
                  className="rounded-xl border border-[#EADBC8] px-3 py-2 text-sm"
                />
                <select
                  value={newStaff.role}
                  onChange={(e) =>
                    setNewStaff((s) => ({ ...s, role: e.target.value }))
                  }
                  className="rounded-xl border border-[#EADBC8] px-3 py-2 text-sm"
                >
                  <option value="staff">Staff (Orders only)</option>
                  <option value="manager">Manager (Products + Orders)</option>
                  <option value="owner">Owner (Full access)</option>
                </select>
                <input
                  required
                  type="password"
                  minLength={8}
                  placeholder="Temp password (8+ chars)"
                  value={newStaff.password}
                  onChange={(e) =>
                    setNewStaff((s) => ({ ...s, password: e.target.value }))
                  }
                  className="rounded-xl border border-[#EADBC8] px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#B43B1B] py-2.5 text-sm font-bold text-white hover:bg-[#932D12] sm:col-span-2"
                >
                  Add Team Account
                </button>
              </form>

              <div className="divide-y divide-[#F4EAE0]">
                {teamUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <div className="font-bold text-[#2A1C12]">
                        {u.name}{' '}
                        <span className="ml-1 rounded bg-[#F7EDE0] px-2 py-0.5 text-[10px] uppercase text-[#5A3D28]">
                          {u.role}
                        </span>
                      </div>
                      <div className="text-xs text-[#6B4F3A]">{u.email}</div>
                    </div>
                    {u.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => handleToggleUserActive(u)}
                        className={`rounded-lg px-3 py-1 text-xs font-bold ${
                          u.is_active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-[#EADBC8] bg-white p-5">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-[#B43B1B]" />
                <h3 className="font-display text-lg font-bold text-[#2A1C12]">
                  Security Audit Trail
                </h3>
              </div>
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#F4EAE0] bg-[#FFFBF5] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-[#2A1C12]">
                      <span>{log.action}</span>
                      <span className="text-[11px] font-normal text-[#8C6D56]">
                        {log.created_at}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[#6B4F3A]">
                      {log.actor_email} ({log.actor_role})
                      {log.target ? ` → ${log.target}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Settings Tab (Owner Only) */}
        {tab === 'settings' && isOwner && settings && (
          <div className="grid gap-6 md:grid-cols-3">
            <form
              onSubmit={handleSaveSettings}
              className="space-y-4 rounded-2xl border border-[#EADBC8] bg-white p-6 md:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-[#2A1C12]">
                  Store & Order Alert Settings
                </h3>
                <button
                  type="button"
                  onClick={handleRevokeOtherSessions}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#EADBC8] px-3 py-1.5 text-xs font-bold text-[#5A3D28] hover:bg-[#FFF7ED]"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Sign Out Other Devices
                </button>
              </div>

              {saveMessage && (
                <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
                  {saveMessage}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                    Store Name
                  </label>
                  <input
                    type="text"
                    value={settings.store_name}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, store_name: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#EADBC8] px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                    Owner Mobile (SMS Alerts)
                  </label>
                  <input
                    type="text"
                    value={settings.owner_phone}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, owner_phone: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#EADBC8] px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                    Owner Email (Email Alerts)
                  </label>
                  <input
                    type="email"
                    value={settings.owner_email}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, owner_email: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#EADBC8] px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                    Tagline
                  </label>
                  <input
                    type="text"
                    value={settings.tagline}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, tagline: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#EADBC8] px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                    Free Shipping Above (₹)
                  </label>
                  <input
                    type="number"
                    value={settings.free_shipping_above}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        free_shipping_above: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#EADBC8] px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                    Shipping Fee (₹)
                  </label>
                  <input
                    type="number"
                    value={settings.shipping_fee}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        shipping_fee: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#EADBC8] px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="border-t border-[#F4EAE0] pt-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8C6D56]">
                  <ShieldCheck className="h-4 w-4 text-[#B43B1B]" />
                  Change Your Password (Optional)
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="password"
                    placeholder="Current password"
                    value={passwordForm.current_password}
                    onChange={(e) =>
                      setPasswordForm((p) => ({
                        ...p,
                        current_password: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#EADBC8] px-3.5 py-2 text-sm"
                  />
                  <input
                    type="password"
                    placeholder="New password (min 8 chars)"
                    value={passwordForm.new_password}
                    onChange={(e) =>
                      setPasswordForm((p) => ({
                        ...p,
                        new_password: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#EADBC8] px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-[#B43B1B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#932D12]"
              >
                Save Settings
              </button>
            </form>

            <div className="space-y-3 rounded-2xl border border-[#EADBC8] bg-white p-5">
              <h3 className="font-display text-lg font-bold text-[#2A1C12]">
                Gateway & Alerts Status
              </h3>
              {[
                {
                  name: 'Razorpay Payment Gateway',
                  live: settings.integrations?.razorpayConfigured,
                  env: 'RAZORPAY_KEY_ID / SECRET',
                },
                {
                  name: 'Razorpay Webhook',
                  live: settings.integrations?.webhookConfigured,
                  env: 'RAZORPAY_WEBHOOK_SECRET',
                },
                {
                  name: 'Twilio SMS Alerts',
                  live: settings.integrations?.smsConfigured,
                  env: 'TWILIO_ACCOUNT_SID / TOKEN',
                },
                {
                  name: 'SMTP / Gmail Email',
                  live: settings.integrations?.emailConfigured,
                  env: 'SMTP_USER / SMTP_PASS',
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="rounded-xl border border-[#F4EAE0] bg-[#FFFBF5] p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-[#2A1C12]">
                    <span>{item.name}</span>
                    {item.live ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Live
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <AlertCircle className="h-3.5 w-3.5" /> Sandbox
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-[#8C6D56]">
                    Configure via <code>{item.env}</code> in <code>.env</code>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {showProductModal && (
        <AdminProductModal
          product={editingProduct}
          onClose={() => setShowProductModal(false)}
          onSaved={async () => {
            setShowProductModal(false);
            await loadDashboardData(user.role);
          }}
        />
      )}
    </div>
  );
}
