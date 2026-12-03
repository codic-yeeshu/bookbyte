import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  addAddress,
  addPaymentMethod,
  changePassword,
  deleteAddress,
  deletePaymentMethod,
  getUserStats,
  updateAddressById,
  updatePreferences,
  updateProfile,
} from '../api/user';
import { getRecentOrders } from '../api/orders';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import Checkbox from '../components/Checkbox';

// Mockups 1g (desktop) and 2f (mobile).

const THEME_OPTIONS = [
  { label: 'Paper', value: 'light' },
  { label: 'Lamplight', value: 'dark' },
  { label: 'System', value: 'system' },
];

const STATUS = {
  placed: { label: 'Order placed', tag: 'tag-accent' },
  packed: { label: 'Packed', tag: 'tag-accent' },
  shipped: { label: 'On its way', tag: 'tag-accent' },
  'out-for-delivery': { label: 'On its way', tag: 'tag-accent' },
  delivered: { label: 'Delivered', tag: 'tag-neutral' },
  cancelled: { label: 'Cancelled', tag: 'tag-neutral' },
};

const EMPTY_ADDR = { label: 'Home', name: '', line1: '', line2: '', city: '', state: '', pincode: '', phone: '', isDefault: false };

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const formatDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const titlesLabel = (titles) => (titles.length > 2 ? `${titles[0]} +${titles.length - 1}` : titles.join(', '));
const capitalise = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);

const Monogram = ({ name, className }) => (
  <span
    className={clsx(
      'grid shrink-0 place-items-center rounded-full border border-accent font-heading text-accent italic',
      className
    )}
  >
    {(name || '?').charAt(0).toUpperCase()}
  </span>
);

const ThemePicker = ({ className, onSelect }) => {
  const { preference, setPreference } = useTheme();
  const handleChange = (value) => {
    setPreference(value);
    onSelect?.(value);
  };
  return (
    <div className={clsx('seg', className)}>
      {THEME_OPTIONS.map(({ label, value }) => (
        <label key={value} className="seg-opt min-h-10 flex-1 justify-center lg:min-h-0 lg:flex-none">
          <input type="radio" name="profile-theme" checked={preference === value} onChange={() => handleChange(value)} />
          {label}
        </label>
      ))}
    </div>
  );
};

const AccountCard = ({ user, setUser }) => {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name || '');
  const [email, setEmail] = useState(user.email || '');
  const [address, setAddress] = useState(user.address || '');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName(user.name || '');
    setEmail(user.email || '');
    setAddress(user.address || '');
    setEditing(false);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const profilePatch = {};
      if (name.trim() !== (user.name || '')) profilePatch.name = name.trim();
      if (email.trim().toLowerCase() !== (user.email || '').toLowerCase()) profilePatch.email = email.trim();

      let nextUser = { ...user };
      if (Object.keys(profilePatch).length > 0) {
        const res = await updateProfile(profilePatch);
        if (res.data) nextUser = { ...nextUser, ...res.data };
      }
      if (address.trim() && address.trim() !== (user.address || '')) {
        const def = (nextUser.addresses || []).find((a) => a.isDefault) || nextUser.addresses?.[0];
        const addrRes = def
          ? await updateAddressById(def._id, { line1: address.trim() })
          : await addAddress({
              label: 'Default',
              name: nextUser.name || nextUser.username || '',
              line1: address.trim(),
              isDefault: true,
            });
        nextUser.addresses = addrRes.data || nextUser.addresses;
        nextUser.address = address.trim();
      }

      setUser(nextUser);
      setEditing(false);
      toast.success(
        profilePatch.email ? 'Details saved. Please re-verify your new email.' : 'Account details saved.'
      );
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't save your details.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form id="account" onSubmit={save} className="flex scroll-mt-6 flex-col gap-3.5 rounded-md border border-divider p-[18px] lg:p-7">
      <div className="flex items-center justify-between">
        <span className="text-[10px] tracking-[.1em] text-accent uppercase">Account</span>
        {user.emailVerified === false && <span className="tag tag-neutral text-[11px]">Verify email</span>}
      </div>
      <div>
        <label htmlFor="profile-name" className="mb-1 block text-xs text-ink/70">Display name</label>
        <input
          id="profile-name"
          className="input"
          value={name}
          placeholder={capitalise(user.username)}
          readOnly={!editing}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="profile-email" className="mb-1 block text-xs text-ink/70">Email</label>
        <input
          id="profile-email"
          type="email"
          className="input"
          value={email}
          readOnly={!editing}
          required
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="profile-address" className="mb-1 block text-xs text-ink/70">Default address</label>
        <input
          id="profile-address"
          className="input"
          value={address}
          readOnly={!editing}
          required
          onChange={(e) => setAddress(e.target.value)}
        />
      </div>
      {editing ? (
        <div className="flex gap-2">
          <button type="submit" disabled={saving || !address.trim() || !email.trim()} className="btn btn-primary">
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button type="button" onClick={reset} className="btn btn-ghost">Cancel</button>
        </div>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="btn btn-secondary self-start">Edit details</button>
      )}
    </form>
  );
};

const AddressesSection = ({ user, setUser }) => {
  const [form, setForm] = useState(EMPTY_ADDR);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const addresses = user.addresses || [];

  const syncAddresses = (nextAddresses) => {
    const def = nextAddresses.find((a) => a.isDefault) || nextAddresses[0];
    setUser((prev) => (prev ? { ...prev, addresses: nextAddresses, address: def ? def.line1 : '' } : prev));
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await addAddress(form);
      syncAddresses(res.data || []);
      setForm(EMPTY_ADDR);
      setAdding(false);
      toast.success('Address added.');
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't add address.");
    } finally {
      setSaving(false);
    }
  };

  const handleDefault = async (addressId) => {
    try {
      const res = await updateAddressById(addressId, { isDefault: true });
      syncAddresses(res.data || []);
      toast.success('Default address updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't update address.");
    }
  };

  const handleDelete = async (addressId) => {
    try {
      const res = await deleteAddress(addressId);
      syncAddresses(res.data || []);
      toast.success('Address removed.');
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete address.");
    }
  };

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <section className="flex flex-col gap-5">
      <div className="flex items-baseline justify-between">
        <div>
          <span className="eyebrow tracking-[.16em]">Account</span>
          <h2 className="m-0 text-[34px] font-normal lg:text-[44px]">Addresses</h2>
        </div>
        <button type="button" onClick={() => setAdding((v) => !v)} className="btn btn-secondary">
          {adding ? 'Cancel' : 'Add address'}
        </button>
      </div>

      {adding && (
        <form onSubmit={handleAdd} className="grid gap-3 rounded-md border border-divider bg-raised p-5 sm:grid-cols-2">
          <input className="input" placeholder="Label (Home, Work)" value={form.label} onChange={setField('label')} />
          <input className="input" placeholder="Recipient name" value={form.name} onChange={setField('name')} />
          <input className="input sm:col-span-2" placeholder="Address line 1 *" required value={form.line1} onChange={setField('line1')} />
          <input className="input sm:col-span-2" placeholder="Address line 2" value={form.line2} onChange={setField('line2')} />
          <input className="input" placeholder="City" value={form.city} onChange={setField('city')} />
          <input className="input" placeholder="State" value={form.state} onChange={setField('state')} />
          <input className="input" placeholder="Pincode" value={form.pincode} onChange={setField('pincode')} />
          <input className="input" placeholder="Phone" value={form.phone} onChange={setField('phone')} />
          <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
            <Checkbox checked={form.isDefault} onChange={(v) => setForm((f) => ({ ...f, isDefault: v }))} label="Set as default" />
            <span>Make this my default address</span>
          </label>
          <div className="sm:col-span-2">
            <button type="submit" disabled={saving || !form.line1.trim()} className="btn btn-primary">
              {saving ? 'Saving…' : 'Save address'}
            </button>
          </div>
        </form>
      )}

      {addresses.length === 0 ? (
        <p className="m-0 border-y border-divider py-6 text-muted">No saved addresses yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {addresses.map((addr) => (
            <div key={addr._id} className="flex flex-col justify-between gap-3 rounded-md border border-divider p-5">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] tracking-[.1em] text-accent uppercase">{addr.label || 'Address'}</span>
                  {addr.isDefault && <span className="tag tag-accent">Default</span>}
                </div>
                {addr.name && <span className="font-heading text-lg font-medium">{addr.name}</span>}
                <p className="m-0 text-sm text-ink">
                  {[addr.line1, addr.line2, [addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {addr.phone && <span className="text-xs text-muted">{addr.phone}</span>}
              </div>
              <div className="flex gap-3 text-xs">
                {!addr.isDefault && (
                  <button type="button" onClick={() => handleDefault(addr._id)} className="cursor-pointer border-0 bg-transparent p-0 text-accent underline underline-offset-4">
                    Set default
                  </button>
                )}
                <button type="button" onClick={() => handleDelete(addr._id)} className="cursor-pointer border-0 bg-transparent p-0 text-danger underline underline-offset-4">
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

const PaymentMethodsSection = ({ user, setUser }) => {
  const [type, setType] = useState('upi');
  const [label, setLabel] = useState('');
  const [vpa, setVpa] = useState('');
  const [last4, setLast4] = useState('');
  const [saving, setSaving] = useState(false);
  const methods = user.paymentMethods || [];

  const handleAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = type === 'upi' ? { type, label, vpa } : { type, label, last4 };
      const res = await addPaymentMethod(payload);
      setUser((prev) => (prev ? { ...prev, paymentMethods: res.data || [] } : prev));
      setLabel('');
      setVpa('');
      setLast4('');
      toast.success('Payment method saved.');
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't save payment method.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (methodId) => {
    try {
      const res = await deletePaymentMethod(methodId);
      setUser((prev) => (prev ? { ...prev, paymentMethods: res.data || [] } : prev));
      toast.success('Payment method removed.');
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't remove payment method.");
    }
  };

  return (
    <section className="flex flex-col gap-5">
      <div>
        <span className="eyebrow tracking-[.16em]">Account</span>
        <h2 className="m-0 text-[34px] font-normal lg:text-[44px]">Payment methods</h2>
      </div>

      <form onSubmit={handleAdd} className="flex flex-col gap-3 rounded-md border border-divider bg-raised p-5">
        <div className="seg self-start">
          {[
            { label: 'UPI', value: 'upi' },
            { label: 'Card (last 4)', value: 'card' },
          ].map((opt) => (
            <label key={opt.value} className="seg-opt">
              <input type="radio" name="pm-type" checked={type === opt.value} onChange={() => setType(opt.value)} />
              {opt.label}
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="input" placeholder="Label (e.g. Personal UPI, HDFC Visa)" value={label} onChange={(e) => setLabel(e.target.value)} />
          {type === 'upi' ? (
            <input className="input" placeholder="UPI ID (name@bank)" required value={vpa} onChange={(e) => setVpa(e.target.value)} />
          ) : (
            <input className="input" placeholder="Last 4 digits (e.g. 4242)" maxLength={4} pattern="\d{4}" required value={last4} onChange={(e) => setLast4(e.target.value)} />
          )}
        </div>
        <span className="text-xs text-muted">Only UPI IDs or tokenized card last-4 digits are stored — never full card numbers.</span>
        <button type="submit" disabled={saving} className="btn btn-primary self-start">
          {saving ? 'Saving…' : 'Save method'}
        </button>
      </form>

      {methods.length === 0 ? (
        <p className="m-0 border-y border-divider py-6 text-muted">No saved payment methods yet.</p>
      ) : (
        <div className="flex flex-col border-t border-divider">
          {methods.map((pm) => (
            <div key={pm._id} className="flex items-center justify-between gap-4 border-b border-divider py-4">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-heading text-lg font-medium">
                    {pm.label || (pm.type === 'upi' ? 'UPI' : 'Card')}
                  </span>
                  {pm.isDefault && <span className="tag tag-accent">Default</span>}
                </div>
                <span className="text-sm text-muted tabular-nums">
                  {pm.type === 'upi' ? pm.vpa : `•••• ${pm.last4}`}
                </span>
              </div>
              <button type="button" onClick={() => handleDelete(pm._id)} className="cursor-pointer border-0 bg-transparent p-0 text-xs text-danger underline underline-offset-4">
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

const SettingsSection = ({ user, setUser, onSyncTheme }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const newsletter = Boolean(user.preferences?.newsletter);

  const handlePassword = async (e) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleNewsletter = async (checked) => {
    try {
      const res = await updatePreferences({ newsletter: checked });
      setUser((prev) => (prev ? { ...prev, preferences: res.data } : prev));
      toast.success(checked ? 'Subscribed to shop notes.' : 'Unsubscribed from shop notes.');
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't update preference.");
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <div>
        <span className="eyebrow tracking-[.16em]">Account</span>
        <h2 className="m-0 text-[34px] font-normal lg:text-[44px]">Settings</h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handlePassword} className="flex flex-col gap-3.5 rounded-md border border-divider p-6">
          <span className="text-[10px] tracking-[.1em] text-accent uppercase">Password</span>
          <div>
            <label htmlFor="pw-current" className="mb-1 block text-xs text-ink/70">Current password</label>
            <input id="pw-current" type="password" className="input" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
          <div>
            <label htmlFor="pw-new" className="mb-1 block text-xs text-ink/70">New password (min 6 characters)</label>
            <input id="pw-new" type="password" className="input" minLength={6} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <button type="submit" disabled={savingPassword || !currentPassword || newPassword.length < 6} className="btn btn-primary self-start">
            {savingPassword ? 'Updating…' : 'Update password'}
          </button>
        </form>

        <div className="flex flex-col gap-4 rounded-md border border-divider p-6">
          <span className="text-[10px] tracking-[.1em] text-accent uppercase">Preferences</span>
          <div className="flex flex-col gap-2">
            <span className="text-xs text-ink/70">Reading light (synced across devices)</span>
            <ThemePicker className="flex lg:inline-flex lg:self-start" onSelect={onSyncTheme} />
          </div>
          <label className="flex cursor-pointer items-center gap-3 border-t border-divider pt-4 text-sm">
            <Checkbox checked={newsletter} onChange={handleNewsletter} label="Newsletter" />
            <span>Send me weekly reading lists & shop dispatches</span>
          </label>
        </div>
      </div>
    </section>
  );
};

const ProfilePage = () => {
  const { user, isAuthenticated, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [orders, setOrders] = useState(null);
  const [totalOrders, setTotalOrders] = useState(0);
  const [ordersStatus, setOrdersStatus] = useState('loading');
  const [showingAll, setShowingAll] = useState(false);
  const [userStats, setUserStats] = useState(null);

  const loadOrders = useCallback((limit = 5) => {
    setOrdersStatus('loading');
    getRecentOrders({ page: 1, limit })
      .then(({ data, total }) => {
        setOrders(data);
        setTotalOrders(total);
        setShowingAll(limit > 5);
        setOrdersStatus('ready');
      })
      .catch((err) => { console.error(err); setOrdersStatus('error'); });
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadOrders(5);
    getUserStats()
      .then((res) => setUserStats(res))
      .catch((err) => console.error('Error fetching user stats:', err));
  }, [isAuthenticated, loadOrders]);

  const handleSyncTheme = async (theme) => {
    try {
      const res = await updatePreferences({ theme });
      setUser((prev) => (prev ? { ...prev, preferences: res.data } : prev));
    } catch (err) {
      console.error('Error syncing theme preference:', err);
    }
  };

  if (!isAuthenticated || !user) {
    return (
      <div className="page flex flex-col items-start gap-4 pt-10 pb-16 lg:pt-16">
        <span className="eyebrow tracking-[.16em]">Your account</span>
        <h1 className="m-0 text-[50px] leading-none font-normal tracking-[-0.025em] lg:text-[68px]">Welcome back.</h1>
        <p className="m-0 max-w-[460px] text-muted">Sign in to see your orders, your shelf and your settings.</p>
        <div className="flex gap-3">
          <Link to="/login" className="btn btn-primary">Sign in</Link>
          <Link to="/signup" className="btn btn-ghost">Create a free account</Link>
        </div>
      </div>
    );
  }

  const displayName = user.name?.trim() || capitalise(user.username);
  const since = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : null;

  const handleSignOut = () => {
    logout();
    navigate('/');
  };

  const NAV = [
    { label: 'Overview', active: activeTab === 'overview', onClick: () => setActiveTab('overview') },
    { label: 'Orders', onClick: () => { setActiveTab('overview'); setTimeout(() => document.getElementById('orders')?.scrollIntoView({ behavior: 'smooth' }), 0); } },
    { label: 'Favourites', to: '/favourites' },
    { label: 'Addresses', active: activeTab === 'addresses', onClick: () => setActiveTab('addresses') },
    { label: 'Payment methods', active: activeTab === 'payments', onClick: () => setActiveTab('payments') },
    { label: 'Settings', active: activeTab === 'settings', onClick: () => setActiveTab('settings') },
    { label: 'Sign out', onClick: handleSignOut, danger: true },
  ];

  const navItem = ({ label, to, onClick, active, danger }, mobile) => {
    const className = clsx(
      'flex w-full cursor-pointer items-center justify-between border-0 border-b border-divider bg-transparent p-0 text-left text-[15px] no-underline',
      mobile ? 'min-h-[52px]' : 'py-3',
      active ? 'text-accent' : danger ? 'text-danger' : 'text-ink hover:text-accent'
    );
    const mark = mobile ? <ChevronRight size={16} strokeWidth={1.6} className="text-muted" /> : active && <span className="text-accent">—</span>;
    if (to) return <Link key={label} to={to} className={className}>{label}{mark}</Link>;
    return <button key={label} type="button" onClick={onClick} className={className} aria-current={active ? 'page' : undefined}>{label}{mark}</button>;
  };

  const stats = [
    { v: userStats ? userStats.booksBought : '—', k: 'Books bought' },
    { v: userStats ? userStats.shelfCount : (user.favourites?.length ?? 0), k: 'On your shelf' },
    { v: userStats ? userStats.reviewsWritten : '—', k: 'Reviews written' },
  ];

  return (
    <div className="page pb-7 lg:grid lg:grid-cols-[260px_1fr] lg:gap-16 lg:pt-16 lg:pb-20">
      <aside className="hidden flex-col gap-7 lg:flex">
        <div className="flex flex-col items-start gap-3">
          <Monogram name={displayName} className="size-[88px] text-[40px] shadow-[inset_0_0_0_5px_var(--color-bg),inset_0_0_0_6px_var(--color-divider)]" />
          <div className="flex flex-col gap-0.5">
            <span className="font-heading text-[28px] font-medium">{displayName}</span>
            {since && <span className="text-[13px] text-muted italic">Reader since {since}</span>}
          </div>
        </div>
        <nav className="flex flex-col border-t border-divider">{NAV.map((item) => navItem(item, false))}</nav>
      </aside>

      <div className="flex flex-col gap-6 lg:gap-12">
        {activeTab === 'addresses' ? (
          <AddressesSection user={user} setUser={setUser} />
        ) : activeTab === 'payments' ? (
          <PaymentMethodsSection user={user} setUser={setUser} />
        ) : activeTab === 'settings' ? (
          <SettingsSection user={user} setUser={setUser} onSyncTheme={handleSyncTheme} />
        ) : (
          <>
            {/* Greeting */}
            <div className="flex items-center gap-4 pt-7 lg:hidden">
              <Monogram name={displayName} className="size-[68px] text-[32px] shadow-[inset_0_0_0_4px_var(--color-bg),inset_0_0_0_5px_var(--color-divider)]" />
              <div className="flex flex-col">
                <h1 className="m-0 text-[34px] leading-none font-normal">{greeting()}, <em className="text-accent">{displayName}.</em></h1>
                {since && <span className="mt-1 text-[13px] text-muted italic">Reader since {since}</span>}
              </div>
            </div>
            <div className="hidden flex-col gap-2 lg:flex">
              <span className="eyebrow tracking-[.16em]">Overview</span>
              <h1 className="m-0 text-[68px] leading-none font-normal tracking-[-0.025em]">{greeting()}, <em className="text-accent">{displayName}.</em></h1>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 border-t border-b border-t-ink border-b-divider">
              {stats.map(({ v, k }) => (
                <div key={k} className="flex flex-col gap-0.5 py-3.5 lg:gap-1 lg:border-r lg:border-divider lg:py-[22px] lg:pr-6 lg:last:border-r-0">
                  <span className="font-heading text-4xl leading-none tabular-nums lg:text-[52px]">{v}</span>
                  <span className="text-xs text-muted lg:text-[13px]">{k}</span>
                </div>
              ))}
            </div>

            {/* Recent orders */}
            <section id="orders" className="flex scroll-mt-6 flex-col gap-2.5 lg:gap-4">
              <div className="flex items-baseline justify-between">
                <h2 className="m-0 text-[26px] font-medium lg:text-[34px]">Recent orders</h2>
                {ordersStatus === 'ready' && !showingAll && totalOrders > orders.length && (
                  <button
                    type="button"
                    onClick={() => loadOrders(50)}
                    className="cursor-pointer border-0 bg-transparent p-0 text-sm text-accent underline underline-offset-4"
                  >
                    See all orders ({totalOrders})
                  </button>
                )}
              </div>
              {ordersStatus === 'loading' ? (
                <div className="h-28 animate-pulse rounded bg-surface" />
              ) : ordersStatus === 'error' ? (
                <div className="flex flex-col items-start gap-3 border-y border-divider py-6">
                  <p className="m-0 text-muted">Couldn't load your orders right now.</p>
                  <button type="button" onClick={() => loadOrders(showingAll ? 50 : 5)} className="btn btn-primary">Try again</button>
                </div>
              ) : orders.length === 0 ? (
                <div className="flex flex-col items-start gap-3 border-y border-divider py-6">
                  <p className="m-0 font-heading text-2xl">No orders yet.</p>
                  <p className="m-0 text-muted">Your first book is waiting on the shelves.</p>
                  <Link to="/discover" className="btn btn-primary">Browse the shelves</Link>
                </div>
              ) : (
                <>
                  <table className="hidden w-full border-collapse text-sm lg:table">
                    <thead>
                      <tr className="border-b border-divider text-left text-[11px] tracking-[.08em] text-ink/60 uppercase">
                        {['Order', 'Placed', 'Books', 'Total', 'Status', ''].map((h) => <th key={h} className="p-2.5 font-normal">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => {
                        const badge = STATUS[o.status] || STATUS.placed;
                        return (
                          <tr key={o._id} className="border-b border-divider hover:bg-ink/[.04]">
                            <td className="p-2.5 tabular-nums">#{o.number}</td>
                            <td className="p-2.5">{formatDate(o.createdAt)}</td>
                            <td className="p-2.5 italic">{titlesLabel(o.titles)}</td>
                            <td className="p-2.5 tabular-nums">₹{o.total.toLocaleString('en-IN')}</td>
                            <td className="p-2.5"><span className={`tag ${badge.tag}`}>{badge.label}</span></td>
                            <td className="p-2.5 text-right">
                              <Link to={`/orders/${o.number}`} className="text-[13px] text-accent underline underline-offset-4">Details</Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="flex flex-col lg:hidden">
                    {orders.map((o) => {
                      const badge = STATUS[o.status] || STATUS.placed;
                      return (
                        <Link
                          key={o._id}
                          to={`/orders/${o.number}`}
                          className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-b border-divider py-3.5 text-ink no-underline"
                        >
                          <span className="font-heading text-[19px] font-semibold italic">{titlesLabel(o.titles)}</span>
                          <span className={`tag ${badge.tag}`}>{badge.label}</span>
                          <span className="text-xs text-muted tabular-nums">#{o.number} · {formatDate(o.createdAt)}</span>
                          <span className="justify-self-end text-sm tabular-nums">₹{o.total.toLocaleString('en-IN')}</span>
                        </Link>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {/* Appearance + account */}
            <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:gap-7">
              <div className="flex flex-col gap-2.5 rounded-md border border-divider p-[18px] lg:gap-3.5 lg:p-7">
                <span className="text-[10px] tracking-[.1em] text-accent uppercase">
                  <span className="lg:hidden">Reading light</span><span className="hidden lg:inline">Appearance</span>
                </span>
                <span className="hidden font-heading text-[22px] font-semibold lg:inline">Reading light</span>
                <p className="m-0 hidden text-[13px] opacity-80 lg:block">Paper by day, lamplight by night — or follow your device.</p>
                <ThemePicker className="flex lg:inline-flex lg:self-start" onSelect={handleSyncTheme} />
              </div>
              <AccountCard user={user} setUser={setUser} />
            </div>
          </>
        )}

        <nav className="flex flex-col lg:hidden">
          {NAV.filter((n) => n.label !== 'Favourites').map((item) => navItem(item, true))}
        </nav>
      </div>
    </div>
  );
};

export default ProfilePage;
