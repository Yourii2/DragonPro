import React, { useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import { ArrowDownAZ, ArrowUpAZ, CheckCircle2, CheckSquare, Clock, Lock, MapPin, Package2, Phone, PhoneCall, PhoneOff, Printer, RotateCcw, Save, ScanLine, ShieldCheck, Trash2, UserCheck, Users2, WalletCards, XCircle, MessageCircle } from 'lucide-react';
import { API_BASE_PATH } from '../services/apiConfig';
import { PrintableOrders } from './PrintableOrderCard';
import CustomSelect from './CustomSelect';
import { cleanBarcode, isOrderMatchingBarcode } from '../services/barcodeUtils';

type RepSummary = {
  id: number;
  name: string;
  phone?: string;
  orders_count: number;
};

type OrderRow = {
  id: number;
  orderNumber?: string;
  order_number?: string;
  customerName?: string;
  customer_name?: string;
  phone?: string;
  phone1?: string;
  phone2?: string;
  address?: string;
  governorate?: string;
  employee?: string;
  page?: string;
  status?: string;
  total?: number | string;
  total_amount?: number | string;
  shipping?: number | string;
  shipping_fees?: number | string;
  shipping_fee?: number | string;
  delivery_fee?: number | string;
  subtotal?: number | string;
  sub_total?: number | string;
  notes?: string;
  products?: Array<{
    quantity?: number | string;
    qty?: number | string;
    name?: string;
    color?: string;
    size?: string;
    productId?: number | string;
    product_id?: number | string;
    price?: number | string;
    unit_price?: number | string;
    price_per_unit?: number | string;
  }>;
};

type WarehouseRow = {
  id: number;
  name: string;
};

type StockSummaryRow = {
  product_id: number;
  product_name: string;
  color: string;
  size: string;
  required_qty: number;
  available_qty: number;
  shortage_qty: number;
};

type AssignmentRow = {
  id: number;
  order_id: number;
  rep_id: number;
  rep_name: string;
  status?: string;
  assigned_at?: string;
  order: OrderRow;
};

type DecisionType = 'wrong_number' | 'confirm' | 'close' | 'no_answer' | 'postponed' | 'cancel' | 'assign';

type StagedDecisionRow = {
  assignment: AssignmentRow;
  decision: DecisionType | 'current';
};

type LoadDataOptions = {
  preserveStaged?: boolean;
};

const toNumber = (value: unknown) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const getOrderTotal = (order: OrderRow) => toNumber(order.total ?? order.total_amount);

const getOrderSubtotal = (order: OrderRow) => {
  if (!order) return 0;
  const shipping = toNumber(order.shipping ?? order.shipping_fees ?? order.shipping_fee ?? order.delivery_fee ?? 0);
  const total = toNumber(order.total ?? order.total_amount ?? 0);

  const subtotalField = order.subtotal ?? order.sub_total;
  if (subtotalField !== undefined && subtotalField !== null) {
    const parsedSub = toNumber(subtotalField);
    if (parsedSub > 0) return parsedSub;
  }

  if (Array.isArray(order.products) && order.products.length > 0) {
    const productsSum = order.products.reduce((sum, item) => {
      const q = toNumber(item.quantity ?? item.qty);
      const p = toNumber(item.price ?? item.unit_price ?? item.price_per_unit);
      return sum + (q * p);
    }, 0);
    if (productsSum > 0) return productsSum;
  }

  return Math.max(0, total - shipping);
};

const getOrderPieces = (order: OrderRow) =>
  Array.isArray(order.products)
    ? order.products.reduce((sum, product) => sum + toNumber(product.quantity ?? product.qty), 0)
    : 0;

const formatCurrency = (value: number) => value.toLocaleString('ar-EG');

// Removed static company variables (name, phone, terms) in favor of dynamic state
const getRepInitials = (name?: string) => {
  if (!name) return '؟';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
};

const getStatusBadgeClass = (status?: string) => {
  switch ((status || '').toLowerCase()) {
    case 'pending':
      return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800/50';
    case 'postponed':
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800/50';
    case 'returned':
      return 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800/50';
    case 'wrong_number':
      return 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800/50';
    case 'confirmed':
      return 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800/50';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
};

const getStatusLabel = (status?: string) => {
  switch ((status || '').toLowerCase()) {
    case 'pending':
      return 'قيد الانتظار';
    case 'returned':
      return 'مرتجع';
    case 'wrong_number':
      return 'رقم خاطئ';
    case 'confirmed':
      return 'مؤكد';
    case 'postponed':
      return 'مؤجل';
    case 'cancelled':
      return 'ملغي';
    case 'no_answer':
      return 'لا يرد';
    case 'closed':
      return 'مغلق';
    case 'with_rep':
      return 'مع المندوب';
    case 'in_delivery':
      return 'قيد التسليم';
    case 'delivered':
      return 'تم التسليم';
    case 'partial':
      return 'مرتجع جزئي';
    default:
      return status || 'غير محدد';
  }
};

const formatDateTime = (value?: string) => {
  if (!value) return 'الآن';
  try {
    const str = String(value).trim();
    const parts = str.replace('T', ' ').split(' ');
    if (parts.length >= 2) {
      const [year, month, day] = parts[0].split('-');
      const timeParts = parts[1].split(':');
      let hour = parseInt(timeParts[0] || '0', 10);
      const min = timeParts[1] || '00';
      const period = hour >= 12 ? 'م' : 'ص';
      hour = hour % 12;
      if (hour === 0) hour = 12;
      const hourDisplay = hour < 10 ? `0${hour}` : `${hour}`;
      return `${year}/${month}/${day} ${hourDisplay}:${min} ${period}`;
    }
  } catch (e) {}
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const getOrderPrimaryPhone = (order: OrderRow) => order.phone || order.phone1 || order.phone2 || '';

const getOrderNumber = (order: OrderRow) => order.orderNumber || order.order_number || String(order.id);

const getOrderCustomerName = (order: OrderRow) => order.customerName || order.customer_name || 'عميل غير مسجل';

const getOrderProducts = (order: OrderRow) => Array.isArray(order.products) ? order.products : [];

const getDecisionLabel = (decision: string) => {
  switch (decision) {
    case 'confirm':
      return 'مؤكدة';
    case 'close':
      return 'مغلقة';
    case 'no_answer':
      return 'لا يرد';
    case 'postponed':
      return 'مؤجلة';
    case 'cancel':
      return 'ملغية';
    default:
      return '';
  }
};

const syncStagedDecisionsWithAssignments = (
  previous: Record<number, StagedDecisionRow>,
  assignmentRows: AssignmentRow[]
) => {
  const assignmentsMap = new Map<number, AssignmentRow>(
    assignmentRows.map((assignment) => [Number(assignment.order_id), assignment])
  );

  return Object.values(previous).reduce<Record<number, StagedDecisionRow>>((next, stagedRow) => {
    const orderId = Number(stagedRow.assignment.order_id);
    const latestAssignment = assignmentsMap.get(orderId);
    if (!latestAssignment) {
      return next;
    }

    next[orderId] = {
      assignment: latestAssignment,
      decision: stagedRow.decision,
    };
    return next;
  }, {});
};

const StatCard: React.FC<{ title: string; value: string | number; sub?: string; iconBoxClass: string; iconColorClass: string; icon: React.ElementType; iconClassName?: string }> = React.memo(({
  title,
  value,
  sub,
  iconBoxClass,
  iconColorClass,
  icon: Icon,
  iconClassName
}) => (
  <div className="rounded-3xl border border-slate-300 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.06)] dark:border-slate-700 dark:bg-slate-800">
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className="text-xs font-black tracking-wide text-slate-700 dark:text-slate-300">{title}</div>
        <div className="mt-2 text-2xl font-black tracking-tight text-slate-950 dark:text-white">{value}</div>
        {sub ? <div className="mt-2 max-w-[18rem] text-xs font-semibold leading-6 text-slate-600 dark:text-slate-300">{sub}</div> : null}
      </div>
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 shadow-sm dark:border-slate-600 ${iconBoxClass}`}>
        <Icon className={`${iconClassName || 'h-5 w-5'} ${iconColorClass}`} />
      </div>
    </div>
  </div>
));

const ScanPanel: React.FC<{
  title: string;
  description: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  icon: React.ElementType;
  iconClass: string;
  buttonClass: string;
  buttonLabel: string;
  inputRef?: React.RefObject<HTMLInputElement>;
}> = ({ title, description, placeholder, value, onChange, onSubmit, disabled, icon: Icon, iconClass, buttonClass, buttonLabel, inputRef }) => (
  <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 dark:border-slate-700 dark:bg-slate-800">
    <div className="relative">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <div className="text-base font-black text-black dark:text-white">{title}</div>
          <div className="mt-1 text-xs leading-6 text-black dark:text-slate-400">{description}</div>
        </div>
        <div className={`rounded-2xl p-3 shadow-sm ${iconClass}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <input
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            onSubmit();
          }
        }}
        placeholder={placeholder}
        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-4 text-base font-bold text-black outline-none transition placeholder:text-black/55 focus:border-blue-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
      />
      <button
        type="button"
        onClick={onSubmit}
        disabled={disabled}
        className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${buttonClass}`}
      >
        <Icon className="h-4 w-4" />
        {buttonLabel}
      </button>
    </div>
  </div>
);

const SmallOrderCard: React.FC<{
  assignment: AssignmentRow;
  badgeLabel: string;
  badgeClass: string;
  iconClass: string;
  actionIcon: React.ElementType;
  actionLabel: string;
  actionClass: string;
  onAction: (assignment: AssignmentRow) => void;
  actionDisabled?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (assignment: AssignmentRow, selected: boolean) => void;
  onWhatsApp?: (assignment: AssignmentRow) => void;
  onUpdateDecision?: (assignment: AssignmentRow, decision: 'wrong_number' | 'confirm' | 'close' | 'no_answer' | 'postponed' | 'cancel' | 'assign') => void;
}> = React.memo(({ assignment, badgeLabel, badgeClass, iconClass, actionIcon: ActionIcon, actionLabel, actionClass, onAction, actionDisabled = false, selectable = false, selected = false, onToggleSelect, onWhatsApp, onUpdateDecision }) => {
  const order = assignment.order || { id: assignment.order_id };
  const orderProducts = getOrderProducts(order);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700 dark:bg-slate-800">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {selectable ? (
            <label className="mb-2 inline-flex cursor-pointer items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={selected}
                onChange={(event) => onToggleSelect?.(assignment, event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              تحديد
            </label>
          ) : null}
          <div className="mb-1 inline-flex rounded-lg bg-slate-100 px-2 py-1 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
            {getOrderNumber(order)}
          </div>
          <h3 className="line-clamp-1 text-xs font-black text-slate-950 dark:text-white">{getOrderCustomerName(order)}</h3>
        </div>
        <div className="flex gap-1 flex-shrink-0">
          <button
            onClick={() => onWhatsApp?.(assignment)}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm hover:bg-emerald-600 transition-colors"
            title="إرسال واتساب"
          >
            <MessageCircle size={14} />
          </button>
          {onAction && onUpdateDecision ? (
            <button
              onClick={() => onAction(assignment)}
              disabled={actionDisabled}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 hover:bg-rose-500 hover:text-white text-rose-600 border border-rose-200 transition-colors dark:bg-rose-950/40 dark:border-rose-800"
              title="حذف الأوردر من قائمة المندوب"
            >
              <Trash2 size={14} />
            </button>
          ) : (
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${iconClass}`}>
              <CheckSquare size={14} />
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className={`rounded-full px-2.5 py-1 font-black ${badgeClass}`}>{badgeLabel}</span>
          <span className={`rounded-full border px-2.5 py-1 font-black ${getStatusBadgeClass(order.status)}`}>{getStatusLabel(order.status)}</span>
        </div>

        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <Phone size={12} className="text-blue-500" />
          <span className="dir-ltr truncate font-mono text-slate-900 dark:text-white">{getOrderPrimaryPhone(order) || '-'}</span>
        </div>

        <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
          <MapPin size={12} className="mt-0.5 shrink-0 text-rose-500" />
          <span className="line-clamp-1 text-slate-900 dark:text-slate-200">{order.governorate || '-'} - {order.address || '-'}</span>
        </div>

        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900/60">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">المنتجات</span>
            <span className="text-[10px] font-black text-slate-700 dark:text-slate-300">{formatCurrency(getOrderSubtotal(order))}</span>
          </div>
          <div className="space-y-1">
            {orderProducts.slice(0, 1).map((product, index) => (
              <div key={`${assignment.id}-${index}`} className="flex justify-between gap-2 text-[10px]">
                <span className="truncate text-slate-700 dark:text-slate-200">{product.name || 'منتج'}</span>
                <span className="shrink-0 font-mono text-slate-500 dark:text-slate-400">x{toNumber(product.quantity ?? product.qty)}</span>
              </div>
            ))}
            {orderProducts.length === 0 ? <div className="text-[10px] text-slate-400">لا توجد منتجات.</div> : null}
            {orderProducts.length > 1 ? <div className="text-[10px] font-bold text-blue-600 dark:text-blue-300">+ {orderProducts.length - 1} إضافي</div> : null}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 text-[10px] text-slate-500 dark:text-slate-400">
          <span className="truncate">المندوب: {assignment.rep_name || '-'}</span>
          <span>{formatDateTime(assignment.assigned_at)}</span>
        </div>
        {onUpdateDecision ? (
          <div className="mt-2 grid grid-cols-5 gap-1">
            <button
              type="button"
              onClick={() => onUpdateDecision(assignment, 'wrong_number')}
              disabled={actionDisabled}
              title="رقم خاطئ"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-purple-600 px-1 py-2 text-[10px] font-black text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PhoneOff size={12} />
              رقم خاطئ
            </button>
            <button
              type="button"
              onClick={() => onUpdateDecision(assignment, 'postponed')}
              disabled={actionDisabled}
              title="مؤجل"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-500 px-1 py-2 text-[10px] font-black text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Clock size={12} />
              مؤجل
            </button>
            <button
              type="button"
              onClick={() => onUpdateDecision(assignment, 'close')}
              disabled={actionDisabled}
              title="مغلق"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-500 px-1 py-2 text-[10px] font-black text-white transition hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Lock size={12} />
              مغلق
            </button>
            <button
              type="button"
              onClick={() => onUpdateDecision(assignment, 'no_answer')}
              disabled={actionDisabled}
              title="لا يرد"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500 px-1 py-2 text-[10px] font-black text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PhoneOff size={12} />
              لا يرد
            </button>
            <button
              type="button"
              onClick={() => onUpdateDecision(assignment, 'cancel')}
              disabled={actionDisabled}
              title="إلغاء"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-500 px-1 py-2 text-[10px] font-black text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <XCircle size={12} />
              إلغاء
            </button>
          </div>
        ) : (
        <button
          type="button"
          onClick={() => onAction(assignment)}
          disabled={actionDisabled}
          className={`mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-black text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${actionClass}`}
        >
          <ActionIcon size={13} />
          {actionLabel}
        </button>
        )}
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.selected === nextProps.selected &&
    prevProps.assignment.id === nextProps.assignment.id &&
    prevProps.assignment.status === nextProps.assignment.status &&
    prevProps.assignment.order?.status === nextProps.assignment.order?.status &&
    prevProps.assignment.order?.total === nextProps.assignment.order?.total &&
    prevProps.assignment.order?.notes === nextProps.assignment.order?.notes &&
    prevProps.actionDisabled === nextProps.actionDisabled
  );
});

const OrderConfirmations: React.FC = () => {
  const [reps, setReps] = useState<RepSummary[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRow[]>([]);
  const [selectedRepId, setSelectedRepId] = useState<number | null>(null);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<number | null>(null);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [assignBarcode, setAssignBarcode] = useState('');
  const [cancelBarcode, setCancelBarcode] = useState('');
  const [scanDecision, setScanDecision] = useState<'wrong_number' | 'confirm' | 'close' | 'no_answer' | 'postponed' | 'cancel'>('wrong_number');
  const [ordersToPrint, setOrdersToPrint] = useState<any[] | null>(null);
  const [selectedActiveOrderIds, setSelectedActiveOrderIds] = useState<number[]>([]);
  const [selectedCancelledOrderIds, setSelectedCancelledOrderIds] = useState<number[]>([]);
  const assignInputRef = useRef<HTMLInputElement | null>(null);
  const stockSummaryRequestRef = useRef(0);
  const [stockSummaryRows, setStockSummaryRows] = useState<StockSummaryRow[]>([]);
  const [stockSummaryLoading, setStockSummaryLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('wrong_number');
  const [activeSortAsc, setActiveSortAsc] = useState(false);

  const [users, setUsers] = useState<any[]>([]);
  const [companySettings, setCompanySettings] = useState<any>({
    name: localStorage.getItem('Dragon_company_name') || 'اسم الشركة',
    phone: localStorage.getItem('Dragon_company_phone') || '01000000000',
    address: localStorage.getItem('Dragon_company_address') || '',
    terms: localStorage.getItem('Dragon_company_terms') || 'المعاينة حق للعميل قبل الاستلام.',
    logo: localStorage.getItem('Dragon_company_logo_url') || localStorage.getItem('Dragon_company_logo') || null
  });

  useEffect(() => {
    (async () => {
      try {
        const resp = await fetch(`${API_BASE_PATH}/get_settings.php`);
        const jr = await resp.json().catch(() => null);
        if (jr && jr.success && jr.data) {
          const s = jr.data;
          setCompanySettings((prev: any) => ({
            ...prev,
            name: s.company_name || prev.name,
            phone: s.company_phone || prev.phone,
            address: s.company_address || prev.address,
            terms: s.company_terms || prev.terms,
            logo: s.company_logo_url || s.company_logo || prev.logo
          }));
          if (s.waybill_template) {
            localStorage.setItem('Dragon_waybill_template', String(s.waybill_template));
          }
        }
      } catch (e) {}

      fetch(`${API_BASE_PATH}/api.php?module=users&action=getAll`)
        .then(r => r.json())
        .then(jr => {
          if (jr?.success && Array.isArray(jr.data)) setUsers(jr.data);
        })
        .catch(() => {});
    })();
  }, []);

  const loadAssignmentsForRep = async (repId: number) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=getConfirmationAssignments&rep_id=${repId}`).then(r => r.json());
      const assignmentRows: AssignmentRow[] = res?.success ? res.data || [] : [];
      setAssignments(assignmentRows);
      setSelectedActiveOrderIds((prev) => {
        const validIds = new Set(
          assignmentRows
            .filter((assignment) => String(assignment.status || '').toLowerCase() === 'assigned')
            .map((assignment) => Number(assignment.order_id))
        );
        return prev.filter((id) => validIds.has(Number(id)));
      });
      setSelectedCancelledOrderIds((prev) => {
        const validIds = new Set(
          assignmentRows
            .filter((assignment) => String(assignment.status || '').toLowerCase() === 'cancelled')
            .map((assignment) => Number(assignment.order_id))
        );
        return prev.filter((id) => validIds.has(Number(id)));
      });
    } catch (error) {
      console.error('Failed to load rep assignments', error);
    } finally {
      setLoading(false);
    }
  };

  const loadData = async (preferredRepId?: number | null, options?: LoadDataOptions) => {
    setLoading(true);
    try {
      const nextRepId = preferredRepId !== undefined ? preferredRepId : selectedRepId;

      const promises: Promise<any>[] = [
        fetch(`${API_BASE_PATH}/api.php?module=sales&action=getConfirmationRepSummary`).then((res) => res.json())
      ];

      if (nextRepId) {
        promises.push(fetch(`${API_BASE_PATH}/api.php?module=sales&action=getConfirmationAssignments&rep_id=${nextRepId}`).then((res) => res.json()));
      } else {
        promises.push(Promise.resolve({ success: true, data: [] }));
      }

      const [repsRes, assignmentsRes] = await Promise.all(promises);

      const repRows: RepSummary[] = repsRes?.success ? repsRes.data || [] : [];
      const assignmentRows: AssignmentRow[] = assignmentsRes?.success ? assignmentsRes.data || [] : [];
      setReps(repRows);
      setAssignments(assignmentRows);
      setSelectedActiveOrderIds((prev) => {
        const validIds = new Set(
          assignmentRows
            .filter((assignment) => String(assignment.status || '').toLowerCase() === 'assigned')
            .map((assignment) => Number(assignment.order_id))
        );
        return prev.filter((id) => validIds.has(Number(id)));
      });
      setSelectedCancelledOrderIds((prev) => {
        const validIds = new Set(
          assignmentRows
            .filter((assignment) => String(assignment.status || '').toLowerCase() === 'cancelled')
            .map((assignment) => Number(assignment.order_id))
        );
        return prev.filter((id) => validIds.has(Number(id)));
      });

      if (repsRes?.success && repRows.length > 0) {
        if (nextRepId && repRows.some((rep) => Number(rep.id) === Number(nextRepId))) {
          if (selectedRepId !== Number(nextRepId)) {
            setSelectedRepId(Number(nextRepId));
          }
        } else if (nextRepId && !repRows.some((rep) => Number(rep.id) === Number(nextRepId))) {
          setSelectedRepId(null);
          setAssignments([]);
        }
      }
    } catch (error) {
      console.error('Failed to load confirmation board', error);
      Swal.fire('خطأ', 'تعذر تحميل بيانات تأكيد الأوردرات.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Initial load
    loadData();
  }, []);

  useEffect(() => {
    // When selectedRepId changes, fetch only its assignments without reloading the entire rep summary list
    if (selectedRepId) {
      loadAssignmentsForRep(selectedRepId);
    } else {
      setAssignments([]);
    }
  }, [selectedRepId]);

  useEffect(() => {
    const fetchWarehousesAndDefaults = async () => {
      try {
        const [whRes, defRes] = await Promise.all([
          fetch(`${API_BASE_PATH}/api.php?module=warehouses&action=getAll`).then(r => r.json()).catch(() => null),
          fetch(`${API_BASE_PATH}/api.php?module=permissions&action=getUserDefaults`).then(r => r.json()).catch(() => null)
        ]);
        
        const rows: WarehouseRow[] = whRes?.success ? (whRes.data || []) : [];
        setWarehouses(rows);
        
        const userDefaults = defRes?.success ? defRes.data : null;
        const defaultWid = userDefaults?.default_warehouse_id ? Number(userDefaults.default_warehouse_id) : null;

        setSelectedWarehouseId((prev) => {
          if (prev && rows.some((row) => Number(row.id) === Number(prev))) return prev;
          if (defaultWid && rows.some((row) => Number(row.id) === defaultWid)) return defaultWid;
          return null;
        });
      } catch (error) {
        console.error('Failed to load warehouses', error);
      }
    };
    fetchWarehousesAndDefaults();
  }, []);

  useEffect(() => {
    if (ordersToPrint && ordersToPrint.length > 0) {
      setTimeout(() => {
        window.print();
        setTimeout(() => setOrdersToPrint(null), 1000);
      }, 500);
    }
  }, [ordersToPrint]);
  
  const waTemplates = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('Dragon_wa_templates') || '[]');
    } catch { return []; }
  }, []);

  const openWhatsApp = (assignment: AssignmentRow) => {
    const order = assignment.order || { id: assignment.order_id };
    const phone = getOrderPrimaryPhone(order);
    if (!phone) {
      Swal.fire('تنبيه', 'لا يوجد رقم هاتف لهذا الأوردر.', 'warning');
      return;
    }

    if (waTemplates.length === 0) {
      // Direct opening if no templates
      const url = `https://wa.me/2${phone}`;
      window.open(url, '_blank');
      return;
    }

    // Show template selector
    Swal.fire({
      title: 'اختر قالب الرسالة',
      input: 'select',
      inputOptions: waTemplates.reduce((acc: any, t: any) => {
        acc[t.id] = t.name;
        return acc;
      }, {}),
      inputPlaceholder: 'اختر القالب...',
      showCancelButton: true,
      confirmButtonText: 'إرسال',
      cancelButtonText: 'إلغاء',
    }).then((result) => {
      if (result.isConfirmed) {
        const tpl = waTemplates.find((t: any) => t.id === result.value);
        if (tpl) {
          let text = tpl.text
            .replace(/\[الاسم\]/g, getOrderCustomerName(order))
            .replace(/\[رقم_الطلب\]/g, getOrderNumber(order))
            .replace(/\[المبلغ\]/g, formatCurrency(toNumber(getOrderTotal(order))));
          
          const url = `https://wa.me/2${phone}?text=${encodeURIComponent(text)}`;
          window.open(url, '_blank');
        }
      }
    });
  };

  const selectedRep = useMemo(
    () => reps.find((rep) => Number(rep.id) === Number(selectedRepId)) || null,
    [reps, selectedRepId]
  );

  const selectedRepOrders = useMemo(
    () => assignments
      .filter((assignment) => Number(assignment.rep_id) === Number(selectedRepId))
      .sort((a, b) => {
        const timeA = new Date(a.assigned_at || 0).getTime();
        const timeB = new Date(b.assigned_at || 0).getTime();
        return activeSortAsc ? timeA - timeB : timeB - timeA;
      }),
    [assignments, selectedRepId, activeSortAsc]
  );

  const activeSelectedRepOrders = useMemo(
    () => selectedRepOrders.filter((assignment) => String(assignment.status || '').toLowerCase() === 'assigned'),
    [selectedRepOrders]
  );

  useEffect(() => {
    const activeIds = new Set(activeSelectedRepOrders.map((assignment) => Number(assignment.order_id)));
    setSelectedActiveOrderIds((prev) => prev.filter((id) => activeIds.has(Number(id))));
  }, [activeSelectedRepOrders]);

  const cancelledAssignments = useMemo(
    () => selectedRepOrders.filter((assignment) => String(assignment.status || '').toLowerCase() === 'cancelled'),
    [selectedRepOrders]
  );

  const cancelledOrders = useMemo(
    () => cancelledAssignments.map((assignment) => ({ assignment, decision: 'cancel' as const })),
    [cancelledAssignments]
  );

  const wrongNumberAssignments = useMemo(
    () => selectedRepOrders.filter((assignment) => String(assignment.status || '').toLowerCase() === 'wrong_number'),
    [selectedRepOrders]
  );

  const postponedAssignments = useMemo(
    () => selectedRepOrders.filter((assignment) => String(assignment.status || '').toLowerCase() === 'postponed'),
    [selectedRepOrders]
  );

  const closedAssignments = useMemo(
    () => selectedRepOrders.filter((assignment) => String(assignment.status || '').toLowerCase() === 'closed'),
    [selectedRepOrders]
  );

  const noAnswerAssignments = useMemo(
    () => selectedRepOrders.filter((assignment) => String(assignment.status || '').toLowerCase() === 'no_answer'),
    [selectedRepOrders]
  );

  const confirmedAssignments = useMemo(
    () => selectedRepOrders.filter((assignment) => String(assignment.status || '').toLowerCase() === 'confirmed'),
    [selectedRepOrders]
  );

  useEffect(() => {
    const cancelledIds = new Set(cancelledAssignments.map((assignment) => Number(assignment.order_id)));
    setSelectedCancelledOrderIds((prev) => prev.filter((id) => cancelledIds.has(Number(id))));
  }, [cancelledAssignments]);

  const totalOrdersForSelectedRep = activeSelectedRepOrders.length;
  const totalPiecesForSelectedRep = activeSelectedRepOrders.reduce(
    (sum, assignment) => sum + getOrderPieces(assignment.order || { id: assignment.order_id }),
    0
  );
  const totalValueForSelectedRep = activeSelectedRepOrders.reduce((sum, assignment) => sum + getOrderSubtotal(assignment.order || { id: assignment.order_id }), 0);

  const refreshStockSummary = async (orderIdsOverride?: number[]) => {
    const warehouseId = Number(selectedWarehouseId || 0);
    if (warehouseId <= 0) {
      setStockSummaryRows([]);
      return;
    }

    const ids = Array.from(new Set((orderIdsOverride && orderIdsOverride.length ? orderIdsOverride : activeSelectedRepOrders.map((assignment) => Number(assignment.order_id))).filter((id) => Number(id) > 0)));
    const requestId = stockSummaryRequestRef.current + 1;
    stockSummaryRequestRef.current = requestId;

    setStockSummaryLoading(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=getConfirmationStockSummary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ warehouse_id: warehouseId, order_ids: ids, include_all_reps_today: false })
      });
      const result = await response.json();
      if (requestId !== stockSummaryRequestRef.current) return;
      if (result?.success) {
        setStockSummaryRows(Array.isArray(result?.data?.items) ? result.data.items : []);
      } else {
        setStockSummaryRows([]);
      }
    } catch (error) {
      if (requestId !== stockSummaryRequestRef.current) return;
      console.error('Failed to load stock summary', error);
      setStockSummaryRows([]);
    } finally {
      if (requestId === stockSummaryRequestRef.current) {
        setStockSummaryLoading(false);
      }
    }
  };

  useEffect(() => {
    refreshStockSummary();
  }, [selectedWarehouseId, activeSelectedRepOrders]);

  const stockShortageCount = stockSummaryRows.filter((row) => Number(row.shortage_qty || 0) > 0).length;
  const stockTotalRequired = stockSummaryRows.reduce((sum, row) => sum + Number(row.required_qty || 0), 0);
  const stockTotalAvailable = stockSummaryRows.reduce((sum, row) => sum + Number(row.available_qty || 0), 0);

  const requireSelectedRep = () => {
    if (!selectedRepId) {
      Swal.fire('تنبيه', 'اختر المندوب أولاً.', 'warning');
      return false;
    }
    return true;
  };

  const requireSelectedWarehouse = () => {
    if (!selectedWarehouseId) {
      Swal.fire('تنبيه', 'اختر المخزن أولاً.', 'warning');
      return false;
    }
    return true;
  };

  const handleAssignBarcode = async () => {
    const rawBarcode = assignBarcode.trim();
    const barcode = cleanBarcode(rawBarcode);
    if (!requireSelectedRep() || !requireSelectedWarehouse() || !barcode) return;
    setAssignBarcode(''); // Clear immediately to prevent scanner buffer concatenation
    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=assignOrderConfirmationByBarcode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rep_id: selectedRepId, warehouse_id: selectedWarehouseId, barcode })
      });
      const result = await response.json();

      if (!result?.success) {
        const shortages: StockSummaryRow[] = Array.isArray(result?.data?.shortages) ? result.data.shortages : [];
        if (shortages.length > 0) {
          const lines = shortages.map((row) => {
            const colorLabel = row.color ? ` / ${row.color}` : '';
            const sizeLabel = row.size ? ` / ${row.size}` : '';
            return `• ${row.product_name || 'منتج'}${colorLabel}${sizeLabel}: مطلوب ${row.required_qty}، متاح ${row.available_qty}`;
          });
          // Do NOT include rejected order in stock summary! Keep current assignments clean:
          await refreshStockSummary();
          await Swal.fire({
            icon: 'warning',
            title: 'المخزون غير كافٍ لهذا الأوردر',
            html: `<div style="text-align: right; line-height: 1.8;">
              <p style="margin-bottom: 8px; font-weight: bold; color: #b91c1c;">لم يتم قبول الأوردر نظراً لعدم توفر كمية كافية في المخزن للمنتجات التالية:</p>
              <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 10px; font-size: 13px; color: #991b1b;">
                ${lines.join('<br/>')}
              </div>
              <p style="margin-top: 10px; font-size: 12px; color: #64748b;">(لم تتم إضافة الأوردر لقائمة التأكيد لتجنب حدوث عجز في المخزون المطلوب)</p>
            </div>`,
            confirmButtonText: 'حسناً',
            confirmButtonColor: '#2563eb'
          });
          return;
        }

        throw new Error(result?.message || 'تعذر إسناد الأوردر.');
      }

      await loadData(selectedRepId, { preserveStaged: true });
      await refreshStockSummary();
      Swal.fire({
        icon: 'success',
        title: 'تم الإسناد',
        text: 'تم إسناد الأوردر للمندوب بنجاح.',
        timer: 1200,
        showConfirmButton: false
      });
    } catch (error: any) {
      await refreshStockSummary();
      Swal.fire('تنبيه', error?.message || 'تعذر إسناد الأوردر.', 'warning');
    } finally {
      setAssignBarcode('');
      assignInputRef.current?.focus();
      setSubmitting(false);
    }
  };

  const resolveAssignmentByBarcode = async (rawCode: string) => {
    const barcode = cleanBarcode(rawCode);
    const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=resolveConfirmationBarcode&barcode=${encodeURIComponent(barcode)}`);
    const result = await response.json();
    if (!result?.success) {
      throw new Error(result?.message || 'تعذر العثور على الأوردر.');
    }
    const orderId = Number(result?.data?.order?.id || 0);
    const assignment = selectedRepOrders.find(
      (item) => Number(item.order_id) === orderId && String(item.status || '').toLowerCase() === 'assigned'
    );
    if (!assignment) {
      throw new Error('هذا الأوردر غير موجود حالياً في قائمة المندوب المختار.');
    }
    if (Number(assignment.rep_id) !== Number(selectedRepId)) {
      throw new Error(`هذا الأوردر تابع إلى مندوب آخر: ${assignment.rep_name || 'غير محدد'}`);
    }
    return assignment;
  };

  const handleDecisionBarcode = async (decision: 'cancel' | 'wrong_number' | 'confirm' | 'close' | 'no_answer' | 'postponed') => {
    const rawBarcode = cancelBarcode.trim();
    const barcode = cleanBarcode(rawBarcode);
    if (!requireSelectedRep()) return;
    if (!barcode) {
      Swal.fire('تنبيه', 'الرجاء كتابة أو مسح باركود الأوردر أولاً.', 'warning');
      return;
    }
    setCancelBarcode(''); // Clear immediately to prevent scanner buffer collision

    // Check if order exists in the representative's assigned orders list (active or other tabs)
    const match = selectedRepOrders.find(
      (item) => isOrderMatchingBarcode(item.order, barcode)
    );

    const payload: any = {
      rep_id: selectedRepId,
      barcode,
      decision
    };
    if (match) {
      payload.order_id = match.order_id;
      payload.barcode = getOrderNumber(match.order || { id: match.order_id });
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=updateOrderConfirmationDecision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.message || `تعذر حفظ حالة الأوردر ${barcode}.`);
      }

      await loadData(selectedRepId);
      await refreshStockSummary();
      setCancelBarcode('');
      const targetTab = decision === 'close' ? 'closed' : decision === 'cancel' ? 'cancelled' : decision === 'confirm' ? 'confirmed' : decision;
      if (['wrong_number', 'postponed', 'closed', 'no_answer', 'cancelled', 'confirmed'].includes(targetTab)) {
        setActiveTab(targetTab);
      }
      const labels: Record<string, string> = { wrong_number: 'رقم خاطئ', confirm: 'مؤكد', postponed: 'مؤجل', close: 'مغلق', no_answer: 'لا يرد', cancel: 'ملغي' };
      Swal.fire('تم', `تم تسجيل حالة "${labels[decision] || decision}" للأوردر.`, 'success');
    } catch (error: any) {
      Swal.fire('تنبيه', error?.message || 'تعذر تحديث الأوردر.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDecision = async (assignment: AssignmentRow, decision: 'wrong_number' | 'confirm' | 'close' | 'no_answer' | 'postponed' | 'cancel' | 'assign') => {
    if (!requireSelectedRep()) return;
    const order = assignment.order || { id: assignment.order_id };
    const orderNum = getOrderNumber(order);
    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=updateOrderConfirmationDecision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          rep_id: selectedRepId, 
          order_id: assignment.order_id, 
          barcode: String(orderNum), 
          decision 
        })
      });
      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.message || `تعذر حفظ حالة الأوردر #${orderNum}.`);
      }
      await loadData(selectedRepId);
      await refreshStockSummary();
      const targetTab = decision === 'close' ? 'closed' : decision === 'cancel' ? 'cancelled' : decision === 'confirm' ? 'confirmed' : decision;
      if (['wrong_number', 'postponed', 'closed', 'no_answer', 'cancelled', 'confirmed'].includes(targetTab)) {
        setActiveTab(targetTab);
      }
      const labels: Record<string, string> = { wrong_number: 'رقم خاطئ', confirm: 'مؤكد', postponed: 'مؤجل', close: 'مغلق', no_answer: 'لا يرد', cancel: 'ملغي', assign: 'نشط' };
      Swal.fire({
        icon: 'success',
        title: 'تم التحديث',
        text: `تم تسجيل حالة "${labels[decision] || decision}" للأوردر #${orderNum}.`,
        timer: 1500,
        showConfirmButton: false
      });
    } catch (error: any) {
      Swal.fire('تنبيه', error?.message || 'تعذر تحديث الأوردر.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActiveOrder = (assignment: AssignmentRow, checked: boolean) => {
    const orderId = Number(assignment.order_id);
    setSelectedActiveOrderIds((prev) => {
      if (checked) {
        if (prev.includes(orderId)) return prev;
        return [...prev, orderId];
      }
      return prev.filter((id) => Number(id) !== orderId);
    });
  };

  const handleToggleSelectAllActiveOrders = (checked: boolean) => {
    if (!checked) {
      setSelectedActiveOrderIds([]);
      return;
    }
    setSelectedActiveOrderIds(activeSelectedRepOrders.map((assignment) => Number(assignment.order_id)));
  };

  const handleToggleCancelledOrder = (assignment: AssignmentRow, checked: boolean) => {
    const orderId = Number(assignment.order_id);
    setSelectedCancelledOrderIds((prev) => {
      if (checked) {
        if (prev.includes(orderId)) return prev;
        return [...prev, orderId];
      }
      return prev.filter((id) => Number(id) !== orderId);
    });
  };

  const handleToggleSelectAllCancelledOrders = (checked: boolean) => {
    if (!checked) {
      setSelectedCancelledOrderIds([]);
      return;
    }
    setSelectedCancelledOrderIds(cancelledAssignments.map((assignment) => Number(assignment.order_id)));
  };

  const handlePrintSelectedOrders = async () => {
    if (selectedActiveOrderIds.length > 0) {
      const selectedOrders = activeSelectedRepOrders
        .filter((assignment) => selectedActiveOrderIds.includes(Number(assignment.order_id)))
        .map((assignment) => {
          const ord = assignment.order;
          if (!ord) return null;
          return {
            ...ord,
            rep_name: ord.rep_name || assignment.rep_name || '',
            repName: ord.repName || assignment.rep_name || ''
          };
        })
        .filter(Boolean);

      if (selectedOrders.length > 0) {
        setOrdersToPrint(selectedOrders);
        return;
      }
    }

    if (activeSelectedRepOrders.length > 0) {
      const selectedOrders = activeSelectedRepOrders
        .map((assignment) => {
          const ord = assignment.order;
          if (!ord) return null;
          return {
            ...ord,
            rep_name: ord.rep_name || assignment.rep_name || '',
            repName: ord.repName || assignment.rep_name || ''
          };
        })
        .filter(Boolean);

      if (selectedOrders.length > 0) {
        setOrdersToPrint(selectedOrders);
        return;
      }
    }

    if (selectedRepId) {
      Swal.fire('تنبيه', 'لا توجد أوردرات نشطة لهذا المندوب للطباعة حالياً.', 'info');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=getConfirmationAssignments`);
      const jr = await res.json();
      if (jr && jr.success && Array.isArray(jr.data) && jr.data.length > 0) {
        const activeAssignments = jr.data.filter((a: any) => String(a.status || '').toLowerCase() === 'assigned');
        const allOrders = activeAssignments.map((a: any) => {
          const ord = a.order;
          if (!ord) return null;
          return {
            ...ord,
            rep_name: ord.rep_name || a.rep_name || '',
            repName: ord.repName || a.rep_name || ''
          };
        }).filter(Boolean);
        if (allOrders.length > 0) {
          setOrdersToPrint(allOrders);
          return;
        }
      }
      Swal.fire('تنبيه', 'لا توجد أوردرات نشطة متاحة للطباعة حالياً.', 'info');
    } catch (e) {
      console.error('Failed to fetch all orders for printing', e);
      Swal.fire('خطأ', 'تعذر جلب الأوردرات للطباعة.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveSelectedOrders = async () => {
    if (!selectedRepId || !selectedActiveOrderIds.length) return;
    const confirm = await Swal.fire({
      title: 'حذف الأوردرات المحددة؟',
      text: `سيتم إزالة ${selectedActiveOrderIds.length} أوردر من قائمة الأوردرات الحالية مع المندوب.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'نعم، احذف المحدد',
      cancelButtonText: 'إلغاء'
    });
    if (!confirm.isConfirmed) return;

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=unassignOrderConfirmations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_ids: selectedActiveOrderIds })
      });
      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.message || 'تعذر حذف الأوردرات المحددة.');
      }
      setSelectedActiveOrderIds([]);
      await loadData(selectedRepId);
      await refreshStockSummary([]);
      Swal.fire('تم', 'تم حذف الأوردرات المحددة من القائمة.', 'success');
    } catch (error: any) {
      Swal.fire('تنبيه', error?.message || 'تعذر حذف الأوردرات المحددة.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintSelectedCancelledOrders = () => {
    const ordersToFilter = selectedCancelledOrderIds.length > 0
      ? cancelledAssignments.filter((assignment) => selectedCancelledOrderIds.includes(Number(assignment.order_id)))
      : cancelledAssignments;

    const selectedOrders = ordersToFilter
      .map((assignment) => {
        const ord = assignment.order;
        if (!ord) return null;
        return {
          ...ord,
          rep_name: ord.rep_name || assignment.rep_name || '',
          repName: ord.repName || assignment.rep_name || ''
        };
      })
      .filter(Boolean);

    if (!selectedOrders.length) {
      Swal.fire('تنبيه', 'لا توجد أوردرات ملغية صالحة للطباعة.', 'warning');
      return;
    }

    setOrdersToPrint(selectedOrders);
  };

  const handleRestoreSelectedCancelledOrders = async () => {
    if (!selectedRepId || !selectedCancelledOrderIds.length) return;
    const confirm = await Swal.fire({
      title: 'استرجاع الأوردرات المحددة؟',
      text: `سيتم استرجاع ${selectedCancelledOrderIds.length} أوردر ملغي وإعادته للأوردرات الحالية.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'نعم، استرجع المحدد',
      cancelButtonText: 'إلغاء'
    });
    if (!confirm.isConfirmed) return;

    setSubmitting(true);
    try {
      let successCount = 0;
      for (const orderId of selectedCancelledOrderIds) {
        const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=restoreCancelledOrderConfirmation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rep_id: selectedRepId, order_id: orderId })
        });
        const result = await response.json();
        if (result?.success) successCount += 1;
      }

      if (successCount === 0) {
        throw new Error('تعذر استرجاع أي أوردر من المحدد.');
      }

      setSelectedCancelledOrderIds([]);
      await loadData(selectedRepId);
      await refreshStockSummary([]);
      Swal.fire('تم', `تم استرجاع ${successCount} أوردر من المحدد.`, 'success');
    } catch (error: any) {
      Swal.fire('تنبيه', error?.message || 'تعذر استرجاع الأوردرات المحددة.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveCurrentOrder = async (assignment: AssignmentRow) => {
    if (!selectedRepId) return;
    const orderNumber = getOrderNumber(assignment.order || { id: assignment.order_id });
    const confirm = await Swal.fire({
      title: 'حذف الأوردر من القائمة؟',
      text: `سيتم إزالة الأوردر ${orderNumber} من الأوردرات الحالية مع المندوب.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'نعم، احذف',
      cancelButtonText: 'إلغاء'
    });
    if (!confirm.isConfirmed) return;

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=unassignOrderConfirmations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_ids: [assignment.order_id] })
      });
      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.message || 'تعذر حذف الأوردر من القائمة.');
      }
      await loadData(selectedRepId);
      await refreshStockSummary([]);
      Swal.fire('تم', 'تم حذف الأوردر من قائمة الأوردرات الحالية.', 'success');
    } catch (error: any) {
      Swal.fire('تنبيه', error?.message || 'تعذر حذف الأوردر.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestoreCancelledOrder = async (assignment: AssignmentRow) => {
    if (!selectedRepId) return;
    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=restoreCancelledOrderConfirmation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rep_id: selectedRepId, order_id: assignment.order_id })
      });
      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.message || 'تعذر استرجاع الأوردر الملغي.');
      }
      await loadData(selectedRepId);
      await refreshStockSummary([]);
      Swal.fire('تم', 'تم استرجاع الأوردر وعودته للأوردرات الحالية.', 'success');
    } catch (error: any) {
      Swal.fire('تنبيه', error?.message || 'تعذر استرجاع الأوردر.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearAllAssignmentsToday = async () => {
    const confirm = await Swal.fire({
      title: 'تصفير كل إسنادات اليوم؟',
      text: 'سيتم مسح كل إسنادات التأكيد لكل المناديب اليوم وإعادة العدادات للصفر.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'نعم، صفّر الآن',
      cancelButtonText: 'إلغاء'
    });
    if (!confirm.isConfirmed) return;

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=clearAllOrderConfirmationsToday`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.message || 'تعذر تصفير إسنادات اليوم.');
      }

      const assignedCount = Number(result?.data?.assigned_count || 0);
      const cancelledCount = Number(result?.data?.cancelled_count || 0);
      const confirmedCount = Number(result?.data?.confirmed_count || 0);
      const postponedCount = Number(result?.data?.postponed_count || 0);

      setSelectedActiveOrderIds([]);
      setSelectedCancelledOrderIds([]);
      await loadData(selectedRepId ?? undefined);
      await refreshStockSummary([]);

      Swal.fire(
        'تم',
        `تم التصفير بنجاح.\nنشط: ${assignedCount} | ملغي: ${cancelledCount} | مؤكد: ${confirmedCount} | مؤجل: ${postponedCount}`,
        'success'
      );
    } catch (error: any) {
      Swal.fire('تنبيه', error?.message || 'تعذر تصفير إسنادات اليوم.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-0 bg-slate-50/50 pb-12 dark:bg-slate-900" dir="rtl">
      <div className="grid gap-6 xl:grid-cols-[1fr_300px] items-start p-4 lg:p-6">
        <div className="space-y-6 min-w-0">
      
      {/* القسم العلوي: الهيرو يمين وشريط المناديب يسار (دائماً جنب بعض) */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="grid gap-4 lg:grid-cols-[1.2fr_2fr]">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-slate-100">
                <Users2 className="h-4 w-4 text-blue-500" />
                اختيار المندوب
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintSelectedOrders}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-black text-white shadow-md hover:bg-blue-700 active:scale-95 transition-all cursor-pointer"
                  title="طباعة الأوردرات"
                >
                  <Printer className="h-4 w-4" />
                  طباعة الأوردرات {selectedActiveOrderIds.length > 0 ? `(${selectedActiveOrderIds.length})` : activeSelectedRepOrders.length > 0 ? `(${activeSelectedRepOrders.length})` : ''}
                </button>
                <div className="rounded-full bg-white px-3 py-1 text-xs font-black text-slate-700 dark:bg-slate-800 dark:text-slate-200">{reps.length}</div>
              </div>
            </div>

            {loading ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">جار تحميل المناديب...</div>
            ) : reps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">لا يوجد مناديب حالياً.</div>
            ) : (
              <>
                <label className="mb-2 block text-xs font-black text-slate-600 dark:text-slate-300">اختر اسم المندوب</label>
                <CustomSelect
                  value={selectedRepId ? String(selectedRepId) : ''}
                  onChange={(v) => setSelectedRepId(v ? Number(v) : null)}
                  options={[
                    { value: '', label: 'اختر مندوب...' },
                    ...reps.map((rep) => ({
                      value: String(rep.id),
                      label: `${rep.name}${rep.phone ? ` - ${rep.phone}` : ''}`,
                      searchLabel: `${rep.name} ${rep.phone || ''}`
                    }))
                  ]}
                  className="w-full"
                />

                {/* تم نقل قائمة المناديب المسند لهم إلى اليسار */}

                <label className="mb-2 mt-3 block text-xs font-black text-slate-600 dark:text-slate-300">اختر المخزن</label>
                <CustomSelect
                  value={selectedWarehouseId ? String(selectedWarehouseId) : ''}
                  onChange={(v) => setSelectedWarehouseId(v ? Number(v) : null)}
                  options={[
                    { value: '', label: 'اختر مخزن...' },
                    ...warehouses.map((warehouse) => ({
                      value: String(warehouse.id),
                      label: warehouse.name,
                      searchLabel: warehouse.name
                    }))
                  ]}
                  className="w-full"
                />
              </>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">عدد الأوردرات مع المندوب</div>
              <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{totalOrdersForSelectedRep}</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">إجمالي عدد القطع مع المندوب</div>
              <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{formatCurrency(totalPiecesForSelectedRep)}</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">إجمالي قيمة الأوردرات (بدون الشحن)</div>
              <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{formatCurrency(totalValueForSelectedRep)}</div>
            </div>

            <div className="sm:col-span-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black text-slate-700 dark:text-slate-300">ملخص احتياج المخزون (للمندوب المختار)</div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintSelectedOrders}
                    disabled={!selectedRepId || activeSelectedRepOrders.length === 0 || submitting || loading}
                    className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1 text-xs font-black text-white shadow-sm transition-all hover:bg-blue-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    طباعة الأوردرات {selectedActiveOrderIds.length > 0 ? `(${selectedActiveOrderIds.length})` : activeSelectedRepOrders.length > 0 ? `(${activeSelectedRepOrders.length})` : ''}
                  </button>
                  <div className={`rounded-full px-3 py-1 text-xs font-black ${stockShortageCount > 0 ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-200' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200'}`}>
                    {stockShortageCount > 0 ? `عجز في ${stockShortageCount} صنف` : 'المخزون كافٍ'}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearAllAssignmentsToday}
                    disabled={submitting || loading}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1 text-xs font-black text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    تصفير الإسنادات
                  </button>
                </div>
              </div>
              <div className="mb-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">المطلوب: {formatCurrency(stockTotalRequired)}</div>
                <div className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">المتاح: {formatCurrency(stockTotalAvailable)}</div>
                <div className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">العناصر: {stockSummaryRows.length}</div>
                <div className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">المخزن: {warehouses.find((row) => Number(row.id) === Number(selectedWarehouseId))?.name || '-'}</div>
              </div>
              <div className="max-h-36 space-y-1 overflow-auto custom-scrollbar rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
                {stockSummaryLoading ? (
                  <div className="px-2 py-3 text-center text-xs text-slate-500 dark:text-slate-400">جار فحص المخزون...</div>
                ) : stockSummaryRows.length === 0 ? (
                  <div className="px-2 py-3 text-center text-xs text-slate-500 dark:text-slate-400">لا توجد بيانات مخزون للعرض.</div>
                ) : (
                  stockSummaryRows.map((row, index) => (
                    <div key={`${row.product_id}-${row.color}-${row.size}-${index}`} className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] ${Number(row.shortage_qty || 0) > 0 ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-200' : 'bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}>
                      <div className="truncate font-bold">
                        {row.product_name || 'منتج'}
                        {row.color ? ` / ${row.color}` : ''}
                        {row.size ? ` / ${row.size}` : ''}
                      </div>
                      <div className="shrink-0 font-mono">{row.required_qty} / {row.available_qty}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* باقي الصفحة (صناديق الباركود والقائمة) */}
      <div className="space-y-6">
        
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-black dark:text-slate-400">مسار التنفيذ</div>
              <h2 className="mt-1 text-xl font-black text-black dark:text-white">نفّذ العملية من نفس الشاشة</h2>
            </div>
            {/* <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-black text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">ابدأ بالمسح أولاً</div>
            </div> */}
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <ScanPanel
              title="1. إسناد أوردر"
              description="امسح الباركود لإضافة الأوردر إلى المندوب المختار إذا كانت حالته مسموحة." 
              placeholder="باركود أو رقم الأوردر"
              value={assignBarcode}
              onChange={setAssignBarcode}
              onSubmit={handleAssignBarcode}
              disabled={submitting || !selectedRepId || !selectedWarehouseId || !assignBarcode.trim()}
              icon={ScanLine}
              iconClass="bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-200"
              buttonClass="bg-blue-600 hover:bg-blue-700"
              buttonLabel="إسناد للمندوب"
              inputRef={assignInputRef}
            />

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 dark:border-slate-700 dark:bg-slate-800">
              <div className="relative">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-base font-black text-black dark:text-white">2. تحديث حالة الأوردر</div>
                    <div className="mt-1 text-xs leading-6 text-black dark:text-slate-400">اختر الحالة أولاً، ثم امسح باركود الأوردر.</div>
                  </div>
                  <div className="rounded-2xl p-3 shadow-sm bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-200">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                </div>

                {/* 1. اختيار الحالة أولاً */}
                <div className="mb-4">
                  <label className="mb-2 block text-xs font-black text-slate-600 dark:text-slate-300">الحالة المراد تطبيقها:</label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['wrong_number', 'postponed', 'close', 'no_answer', 'cancel'] as const).map((dec) => {
                      const isActive = scanDecision === dec;
                      const labels: Record<string, string> = { wrong_number: 'رقم خاطئ', confirm: 'مؤكد', postponed: 'مؤجل', close: 'مغلق', no_answer: 'لا يرد', cancel: 'ملغي' };
                      
                      // Active color classes
                      const activeClasses: Record<string, string> = {
                        wrong_number: 'bg-purple-600 text-white border-purple-600 ring-2 ring-purple-300 dark:ring-purple-800',
                        confirm: 'bg-emerald-500 text-white border-emerald-500 ring-2 ring-emerald-300 dark:ring-emerald-800',
                        postponed: 'bg-blue-500 text-white border-blue-500 ring-2 ring-blue-300 dark:ring-blue-800',
                        close: 'bg-slate-500 text-white border-slate-500 ring-2 ring-slate-300 dark:ring-slate-700',
                        no_answer: 'bg-amber-500 text-white border-amber-500 ring-2 ring-amber-300 dark:ring-amber-800',
                        cancel: 'bg-rose-500 text-white border-rose-500 ring-2 ring-rose-300 dark:ring-rose-800',
                      };
                      
                      // Inactive classes
                      const inactiveClasses = 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';

                      return (
                        <button
                          key={dec}
                          type="button"
                          onClick={() => setScanDecision(dec)}
                          className={`py-3 text-xs font-black rounded-xl border transition-all ${isActive ? activeClasses[dec] : inactiveClasses}`}
                        >
                          {labels[dec]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. حقل مسح الباركود */}
                <div className="space-y-3">
                  <label className="block text-xs font-black text-slate-600 dark:text-slate-300">امسح الباركود أو اكتبه هنا:</label>
                  <input
                    value={cancelBarcode}
                    onChange={(event) => setCancelBarcode(event.target.value)}
                    disabled={submitting}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        if (!submitting) {
                          handleDecisionBarcode(scanDecision);
                        }
                      }
                    }}
                    placeholder="باركود الأوردر..."
                    className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-4 text-base font-bold text-black outline-none transition placeholder:text-black/55 focus:border-blue-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  />

                  {/* زر التحديث الفعلي */}
                  <button
                    type="button"
                    onClick={() => handleDecisionBarcode(scanDecision)}
                    disabled={submitting}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black py-3 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 text-sm"
                  >
                    تطبيق الحالة المختارة
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-black dark:text-slate-400">قائمة التنفيذ</div>
                <h2 className="mt-1 text-xl font-black text-black dark:text-white">نتيجة تنفيذ الأوردرات الحالية</h2>
              </div>
              <div className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-black text-black dark:bg-slate-700 dark:text-slate-200">الحفظ يتم تلقائياً عند الإلغاء</div>
            </div>
          </div>

          <div className="p-5">
            {!selectedRepId ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-black dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                اختر مندوباً من القائمة الجانبية لتظهر قائمة الأوردرات هنا.
              </div>
            ) : activeSelectedRepOrders.length === 0 && cancelledOrders.length === 0 && wrongNumberAssignments.length === 0 && postponedAssignments.length === 0 && closedAssignments.length === 0 && noAnswerAssignments.length === 0 && confirmedAssignments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-black dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                لا توجد أوردرات حالية مع هذا المندوب.
              </div>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {/* العمود الأول: الأوردرات النشطة مع أزرار القرار السريع */}
                <div className="rounded-3xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/40">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-base font-black text-black dark:text-white">الأوردرات الحالية مع المندوب</h3>
                    <div className="flex items-center gap-2">
                      {activeSelectedRepOrders.length > 0 ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveSortAsc(v => !v)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            title={activeSortAsc ? 'من الأقدم إلى الأحدث' : 'من الأحدث إلى الأقدم'}
                          >
                            {activeSortAsc ? <ArrowDownAZ size={14} /> : <ArrowUpAZ size={14} />}
                          </button>
                          <button
                            type="button"
                            onClick={handlePrintSelectedOrders}
                            disabled={submitting || loading || activeSelectedRepOrders.length === 0}
                            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-2.5 py-1.5 text-[11px] font-black text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 shadow-sm"
                            title="طباعة الأوردرات المحددة أو جميع الأوردرات الحالية"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            طباعة {selectedActiveOrderIds.length > 0 ? `المحدد (${selectedActiveOrderIds.length})` : 'الأوردرات'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSelectAllActiveOrders(true)}
                            disabled={submitting || loading}
                            className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-black text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-200"
                          >
                            تحديد الكل
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSelectAllActiveOrders(false)}
                            disabled={submitting || loading}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            إلغاء التحديد
                          </button>
                          {selectedActiveOrderIds.length > 0 ? (
                            <button
                              type="button"
                              onClick={handleRemoveSelectedOrders}
                              disabled={selectedActiveOrderIds.length === 0 || submitting || loading}
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-[11px] font-black text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              حذف المحدد
                            </button>
                          ) : null}
                        </>
                      ) : null}
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-black dark:bg-slate-800 dark:text-slate-200">{activeSelectedRepOrders.length}</span>
                    </div>
                  </div>
                  {activeSelectedRepOrders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-black dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                      لا توجد أوردرات نشطة حالياً.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {activeSelectedRepOrders.map((assignment) => (
                        <SmallOrderCard
                          key={`active-${assignment.id}`}
                          assignment={assignment}
                          badgeLabel="نشط الآن"
                          badgeClass="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-200"
                          iconClass="bg-blue-600"
                          actionLabel="إلغاء"
                          actionClass="bg-rose-600 hover:bg-rose-700"
                          actionIcon={XCircle}
                          onAction={handleRemoveCurrentOrder}
                          actionDisabled={submitting || loading}
                          selectable={true}
                          selected={selectedActiveOrderIds.includes(Number(assignment.order_id))}
                          onToggleSelect={handleToggleActiveOrder}
                          onWhatsApp={openWhatsApp}
                          onUpdateDecision={handleQuickDecision}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* العمود الثاني: الأوردرات المعالجة بتبويبات */}
                <div className="rounded-3xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/40">
                  <div className="mb-3">
                    <h3 className="text-base font-black text-black dark:text-white mb-2">نتائج تأكيد الأوردرات</h3>
                    {/* تبويبات الحالات */}
                    {(() => {
                      const tabs = [
                        { key: 'wrong_number', label: 'رقم خاطئ', count: wrongNumberAssignments.length, badgeClass: 'bg-purple-500 text-white', tabActiveClass: 'bg-purple-600 text-white border-purple-600', tabInactiveClass: 'bg-white text-purple-700 border-purple-200 dark:bg-slate-800 dark:text-purple-300' },
                        { key: 'postponed', label: 'مؤجلة', count: postponedAssignments.length, badgeClass: 'bg-blue-500 text-white', tabActiveClass: 'bg-blue-600 text-white border-blue-600', tabInactiveClass: 'bg-white text-blue-700 border-blue-200 dark:bg-slate-800 dark:text-blue-300' },
                        { key: 'closed', label: 'مغلقة', count: closedAssignments.length, badgeClass: 'bg-slate-500 text-white', tabActiveClass: 'bg-slate-600 text-white border-slate-600', tabInactiveClass: 'bg-white text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300' },
                        { key: 'no_answer', label: 'لا يرد', count: noAnswerAssignments.length, badgeClass: 'bg-amber-500 text-white', tabActiveClass: 'bg-amber-500 text-white border-amber-500', tabInactiveClass: 'bg-white text-amber-700 border-amber-200 dark:bg-slate-800 dark:text-amber-300' },
                        { key: 'cancelled', label: 'ملغية', count: cancelledOrders.length, badgeClass: 'bg-rose-500 text-white', tabActiveClass: 'bg-rose-600 text-white border-rose-600', tabInactiveClass: 'bg-white text-rose-700 border-rose-200 dark:bg-slate-800 dark:text-rose-300' },
                        { key: 'confirmed', label: 'مؤكدة', count: confirmedAssignments.length, badgeClass: 'bg-emerald-500 text-white', tabActiveClass: 'bg-emerald-600 text-white border-emerald-600', tabInactiveClass: 'bg-white text-emerald-700 border-emerald-200 dark:bg-slate-800 dark:text-emerald-300' },
                      ];
                      const activeTabData = tabs.find(t => t.key === activeTab) || tabs[0];
                      const getTabAssignments = (key: string) => {
                        if (key === 'wrong_number') return wrongNumberAssignments;
                        if (key === 'postponed') return postponedAssignments;
                        if (key === 'closed') return closedAssignments;
                        if (key === 'no_answer') return noAnswerAssignments;
                        if (key === 'cancelled') return cancelledAssignments;
                        if (key === 'confirmed') return confirmedAssignments;
                        return [];
                      };
                      const currentItems = getTabAssignments(activeTab);

                      return (
                        <>
                          <div className="flex flex-wrap gap-1.5 mb-3">
                            {tabs.map(tab => (
                              <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-black transition-colors ${activeTab === tab.key ? tab.tabActiveClass : tab.tabInactiveClass}`}
                              >
                                {tab.label}
                                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${activeTab === tab.key ? 'bg-white/20 text-white' : tab.badgeClass}`}>{tab.count}</span>
                              </button>
                            ))}
                          </div>

                          {/* أوردرات التبويب النشط */}
                          {currentItems.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-black dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                              لا توجد أوردرات {activeTabData.label} حالياً.
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {currentItems.map((assignment) => (
                                <SmallOrderCard
                                  key={`${activeTab}-${assignment.id}`}
                                  assignment={assignment}
                                  badgeLabel={activeTabData.label}
                                  badgeClass={activeTab === 'wrong_number' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-200' : activeTab === 'postponed' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-200' : activeTab === 'closed' ? 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200' : activeTab === 'no_answer' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200' : activeTab === 'confirmed' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-200'}
                                  iconClass={activeTab === 'wrong_number' ? 'bg-purple-600' : activeTab === 'postponed' ? 'bg-blue-600' : activeTab === 'closed' ? 'bg-slate-600' : activeTab === 'no_answer' ? 'bg-amber-500' : activeTab === 'confirmed' ? 'bg-emerald-600' : 'bg-rose-600'}
                                  actionLabel={activeTab === 'cancelled' ? 'استرجاع الأوردر' : 'إعادة للنشط'}
                                  actionClass={activeTab === 'cancelled' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'}
                                  actionIcon={RotateCcw}
                                  onAction={activeTab === 'cancelled' ? handleRestoreCancelledOrder : (a) => handleQuickDecision(a, 'assign')}
                                  actionDisabled={submitting || loading}
                                  selectable={activeTab === 'cancelled'}
                                  selected={activeTab === 'cancelled' ? selectedCancelledOrderIds.includes(Number(assignment.order_id)) : false}
                                  onToggleSelect={activeTab === 'cancelled' ? handleToggleCancelledOrder : undefined}
                                  onWhatsApp={openWhatsApp}
                                />
                              ))}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {ordersToPrint ? <PrintableOrders orders={ordersToPrint} companyName={companySettings.name} companyPhone={companySettings.phone} companyAddress={companySettings.address} companyLogo={companySettings.logo || undefined} terms={companySettings.terms} users={users} /> : null}
      
        </div> {/* نهاية العمود الأيمن */}
        
        {/* العمود الأيسر: صندوق المناديب المسند لهم مستقل تماماً */}
        <div className="sticky top-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h3 className="mb-4 text-sm font-black text-slate-800 dark:text-slate-200 border-b border-slate-200 pb-3 dark:border-slate-700 flex items-center justify-between gap-2">
            <div>المناديب المتاحة</div>
            <div className="rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 text-xs font-bold dark:bg-blue-900/40 dark:text-blue-300">{reps.filter(r => r.orders_count > 0).length}</div>
          </h3>
          <div className="max-h-[calc(100vh-140px)] overflow-y-auto custom-scrollbar space-y-3 pr-1">
            {reps.filter(r => r.orders_count > 0).length === 0 ? (
              <div className="text-center text-xs text-slate-500 py-8 dark:text-slate-400 border border-dashed border-slate-200 rounded-2xl dark:border-slate-700">لا يوجد مناديب بأوردرات اليوم</div>
            ) : (
              reps.filter(r => r.orders_count > 0).sort((a, b) => b.orders_count - a.orders_count).map(rep => (
                <div key={`active-rep-side-${rep.id}`} className={`flex flex-col gap-2 p-3 rounded-2xl border transition-all duration-200 ${selectedRepId === rep.id ? 'bg-blue-50 border-blue-200 shadow-sm dark:bg-blue-900/30 dark:border-blue-800' : 'bg-slate-50 border-slate-200 hover:bg-white hover:shadow-sm dark:bg-slate-900/50 dark:border-slate-700 dark:hover:bg-slate-800'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-black text-slate-900 dark:text-slate-100 line-clamp-1">{rep.name}</div>
                    <div className="rounded-lg bg-white px-2 py-1 text-xs font-bold text-blue-600 shadow-sm border border-slate-100 dark:bg-slate-800 dark:border-slate-600 dark:text-blue-400">{rep.orders_count}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRepId(Number(rep.id))}
                    className={`w-full px-3 py-2 rounded-xl text-xs font-black transition-colors ${selectedRepId === rep.id ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-200 shadow-sm hover:border-blue-300 hover:text-blue-600 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600 dark:hover:border-blue-500 dark:hover:text-blue-400'}`}
                  >
                    {selectedRepId === rep.id ? 'المحدد الآن' : 'عرض الأوردرات'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #e2e8f0; border-radius: 20px; }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #334155; }
      `}</style>
    </div>
  );
};

export default OrderConfirmations;