import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getOrderByNumber } from '../api/orders';
import { useAuth } from '../hooks/useAuth';

const STATUS = {
  placed: { label: 'Order placed', tag: 'tag-accent' },
  packed: { label: 'Packed', tag: 'tag-accent' },
  shipped: { label: 'On its way', tag: 'tag-accent' },
  'out-for-delivery': { label: 'On its way', tag: 'tag-accent' },
  delivered: { label: 'Delivered', tag: 'tag-neutral' },
  cancelled: { label: 'Cancelled', tag: 'tag-neutral' },
};

const PAYMENT_LABELS = {
  upi: 'UPI',
  card: 'Card',
  netbanking: 'Net banking',
  cod: 'Cash on delivery',
};

const rupees = (n = 0) => `₹${n.toLocaleString('en-IN')}`;
const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

const OrderDetailsPage = () => {
  const { number } = useParams();
  const { isAuthenticated } = useAuth();
  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    if (!isAuthenticated) {
      setStatus('signed-out');
      return;
    }
    setStatus('loading');
    getOrderByNumber(number)
      .then((res) => {
        setOrder(res.data);
        setStatus('ready');
      })
      .catch((err) => {
        setStatus(err.response?.status === 404 ? 'not-found' : 'error');
      });
  }, [isAuthenticated, number]);

  if (status === 'signed-out') {
    return (
      <div className="page flex flex-col items-start gap-4 pt-12 pb-16">
        <span className="eyebrow tracking-[.16em]">Order</span>
        <h1 className="m-0 text-[44px] leading-none font-normal">Sign in to view this order.</h1>
        <Link to="/login" className="btn btn-primary">Sign in</Link>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="page flex flex-col gap-4 pt-12 pb-16">
        <div className="h-12 w-64 animate-pulse rounded bg-surface" />
        <div className="h-44 animate-pulse rounded bg-surface" />
      </div>
    );
  }

  if (status === 'not-found' || status === 'error' || !order) {
    return (
      <div className="page flex flex-col items-start gap-4 pt-12 pb-16">
        <span className="eyebrow tracking-[.16em]">Order</span>
        <h1 className="m-0 text-[40px] leading-none font-normal">
          {status === 'not-found' ? "We couldn't find that order." : "Couldn't load this order right now."}
        </h1>
        <Link to="/profile" className="btn btn-secondary">← Back to profile</Link>
      </div>
    );
  }

  const badge = STATUS[order.status] || STATUS.placed;
  const addr = order.shippingAddress;

  return (
    <div className="page flex flex-col gap-8 pt-8 pb-16 lg:pt-14 lg:pb-20">
      <div className="flex flex-col gap-3 border-b border-divider pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-2">
          <Link to="/profile" className="self-start text-sm text-muted no-underline hover:text-accent">← Back to profile</Link>
          <span className="eyebrow tracking-[.16em]">Order details</span>
          <h1 className="m-0 font-heading text-[42px] leading-none font-normal tabular-nums lg:text-[60px]">
            #{order.number}
          </h1>
          <span className="text-sm text-muted italic">Placed on {formatDate(order.createdAt)}</span>
        </div>
        <span className={`tag self-start lg:self-end ${badge.tag}`}>{badge.label}</span>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start lg:gap-12">
        <div className="flex flex-col">
          <span className="border-b border-ink pb-2 text-[11px] tracking-[.12em] text-muted uppercase">
            Books ({order.items.reduce((n, i) => n + i.qty, 0)})
          </span>
          {order.items.map((item, idx) => (
            <div key={`${item.book}-${item.format}-${idx}`} className="flex items-baseline justify-between gap-4 border-b border-divider py-4">
              <div className="flex flex-col gap-0.5">
                {item.book ? (
                  <Link to={`/book/${item.book}`} className="font-heading text-xl font-semibold text-ink no-underline hover:text-accent">
                    {item.title}
                  </Link>
                ) : (
                  <span className="font-heading text-xl font-semibold">{item.title}</span>
                )}
                {item.author && <span className="text-sm text-muted italic">{item.author}</span>}
                <span className="text-xs text-muted capitalize">
                  {item.format} · Qty {item.qty} × {rupees(item.unitPrice)}
                </span>
              </div>
              <span className="font-heading text-xl tabular-nums">{rupees(item.unitPrice * item.qty)}</span>
            </div>
          ))}
        </div>

        <aside className="flex flex-col gap-5 rounded-md border border-divider bg-raised p-6">
          <span className="font-heading text-2xl font-medium">Summary</span>
          <div className="flex flex-col gap-2 text-sm tabular-nums">
            <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{rupees(order.subtotal)}</span></div>
            <div className="flex justify-between">
              <span className="text-muted">Shipping</span>
              {order.shipping ? <span>{rupees(order.shipping)}</span> : <span className="text-success">Free</span>}
            </div>
            {order.giftWrap > 0 && (
              <div className="flex justify-between"><span className="text-muted">Gift wrap</span><span>{rupees(order.giftWrap)}</span></div>
            )}
            {order.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-muted">Promo {order.promoCode || ''}</span>
                <span>−{rupees(order.discount)}</span>
              </div>
            )}
          </div>
          <div className="h-px bg-divider" />
          <div className="flex items-baseline justify-between">
            <span className="font-heading text-lg">Total</span>
            <span className="font-heading text-3xl font-medium tabular-nums">{rupees(order.total)}</span>
          </div>

          {addr && (
            <div className="border-t border-divider pt-4 text-sm">
              <span className="mb-1 block text-[10px] tracking-[.12em] text-accent uppercase">Delivery address</span>
              <p className="m-0 text-ink">
                {[addr.name, addr.line1, addr.line2, [addr.city, addr.state, addr.pincode].filter(Boolean).join(', '), addr.phone]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          )}

          {order.payment?.method && (
            <div className="border-t border-divider pt-4 text-sm">
              <span className="mb-1 block text-[10px] tracking-[.12em] text-accent uppercase">Payment</span>
              <p className="m-0 text-ink">
                {PAYMENT_LABELS[order.payment.method] || order.payment.method}
                {order.payment.status && <span className="text-muted"> · {order.payment.status}</span>}
              </p>
            </div>
          )}

          {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
            <div className="border-t border-divider pt-4 text-xs">
              <span className="mb-2 block text-[10px] tracking-[.12em] text-accent uppercase">Timeline</span>
              <div className="flex flex-col gap-1.5">
                {order.statusHistory.map((step, i) => (
                  <div key={`${step.status}-${i}`} className="flex justify-between text-muted">
                    <span>{STATUS[step.status]?.label || step.status}</span>
                    <span className="tabular-nums">{formatDate(step.at)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

export default OrderDetailsPage;
