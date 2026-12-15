import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  Mail,
  Megaphone,
  MessageSquare,
  Package,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  ShieldAlert,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  MAX_PRODUCT_VIDEO_BYTES,
  compressImageToDataUrl,
  uploadProductImage,
  uploadProductVideo,
} from '../lib/media';
import {
  ADMIN_EMAIL,
  AdminNotification,
  BRAND_LOGO_URL,
  Banner,
  CATEGORIES,
  Category,
  CategoryName,
  ColorSizeStock,
  ColorVariant,
  DEFAULT_PROMO_IMAGE,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  PromoBanner,
  StoreSettings,
  getProductCategories,
  normalizeCategoryName,
  productHasCategory,
} from '../types';
import { formatDateTime, formatNaira } from '../utils/format';
import { parseProductVideo } from '../utils/video';
import {
  formatColorStockSummary,
  getProductTotalStock,
  getVariantTotalStock,
  guessColorHex,
  hasAnyLowOrOutColor,
  hasColorVariants,
  normalizeColorVariants,
} from '../utils/variants';

type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'reviews'
  | 'categories'
  | 'promos'
  | 'banners'
  | 'customers'
  | 'settings';

function getReceiptExtension(dataUrl?: string): string {
  if (!dataUrl) return 'jpg';
  if (dataUrl.startsWith('data:application/pdf')) return 'pdf';
  if (dataUrl.startsWith('data:image/png')) return 'png';
  if (dataUrl.startsWith('data:image/webp')) return 'webp';
  return 'jpg';
}

function getReceiptDownloadFilename(orderNumber: string, dataUrl?: string): string {
  const safeNum = (orderNumber || 'ORDER').replace(/[^a-zA-Z0-9_-]/g, '-');
  return `Receipt-${safeNum}.${getReceiptExtension(dataUrl)}`;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const header = parts[0];
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const byteString = atob(parts[1]);
    const bytes = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
      bytes[i] = byteString.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

interface BulkProductDraft {
  key: string;
  name: string;
  price: string;
  oldPrice: string;
  category: CategoryName;
  stock: string;
  sizes: string;
  colors: string;
  description: string;
  imageUrl: string;
}

interface BulkPromoDraft {
  key: string;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonLink: string;
  imageUrl: string;
  isActive: boolean;
}

function titleFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  if (!base) return 'New Item';
  return base
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 120);
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

const EMPTY_PRODUCT: Omit<Product, 'createdAt' | 'updatedAt'> = {
  id: '',
  name: '',
  category: 'Fashion & Accessories',
  categories: ['Fashion & Accessories'],
  price: 25000,
  oldPrice: 32000,
  stock: 15,
  sizes: ['S', 'M', 'L', 'XL'],
  colors: ['Pink', 'Black', 'White'],
  images: [],
  videoUrl: '',
  description: '',
  isFlashSale: false,
  isTrending: true,
  isBestSeller: false,
  isNewArrival: true,
  isVisible: true,
  ratingAvg: 5,
  reviewCount: 0,
};

export const AdminDashboardView: React.FC = () => {
  const {
    isAdmin,
    user,
    products,
    categories,
    orders,
    reviews,
    banner,
    promos,
    promosTableMissing,
    settings,
    adminNotifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    allCustomers,
    fetchAllCustomers,
    fetchAllReviews,
    moderateReview,
    deleteReview,
    saveProduct,
    saveProductsBulk,
    quickUpdateProductStock,
    deleteProduct,
    toggleProductVisibility,
    saveCategory,
    saveBanner,
    savePromo,
    savePromosBulk,
    togglePromoActive,
    deletePromo,
    saveSettings,
    updateOrderStatus,
    verifyBankTransferOrder,
    verifyAndConfirmOrder,
    rejectBankTransferReceipt,
    sendOrderConfirmationEmail,
    navigate,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [orderFilter, setOrderFilter] = useState<
    | 'All'
    | 'Awaiting Verification'
    | 'Paid'
    | 'Processing'
    | 'Shipped'
    | 'Delivered'
    | 'Ready for Pickup'
  >('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [zoomReceipt, setZoomReceipt] = useState<{
    url: string;
    orderNumber: string;
    isPdf: boolean;
  } | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [editingProduct, setEditingProduct] = useState<Omit<Product, 'createdAt' | 'updatedAt'> | null>(
    null
  );
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [sizesInput, setSizesInput] = useState('S, M, L, XL');
  const [colorsInput, setColorsInput] = useState('Pink, Black, White');
  const [priceInput, setPriceInput] = useState('25000');
  const [oldPriceInput, setOldPriceInput] = useState('32000');
  const [stockInput, setStockInput] = useState('15');
  const [colorVariantsDraft, setColorVariantsDraft] = useState<ColorVariant[]>([]);
  const [expandedColorSizes, setExpandedColorSizes] = useState<Record<string, boolean>>({});
  const [uploadingColorId, setUploadingColorId] = useState<string | null>(null);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [savingProduct, setSavingProduct] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmModalDelete, setConfirmModalDelete] = useState(false);
  const [quickStockProduct, setQuickStockProduct] = useState<Product | null>(null);
  const [quickStockVariants, setQuickStockVariants] = useState<ColorVariant[]>([]);
  const [quickStockTotal, setQuickStockTotal] = useState<number>(0);
  const [savingQuickStock, setSavingQuickStock] = useState(false);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [inspectOrder, setInspectOrder] = useState<Order | null>(null);
  const [bannerDraft, setBannerDraft] = useState<Banner>(banner);
  const [promoDraft, setPromoDraft] = useState<PromoBanner>({
    id: '',
    title: 'FREE DELIVERY on Orders Above ₦200,000',
    subtitle:
      'Shop curated fashion, kitchen appliances, beauty & kiddies essentials delivered across Nigeria.',
    buttonText: 'Shop Now',
    buttonLink: 'All',
    imageUrl: DEFAULT_PROMO_IMAGE,
    startsAt: '',
    endsAt: '',
    isActive: true,
  });
  const [savingPromo, setSavingPromo] = useState(false);
  const [uploadingPromoImg, setUploadingPromoImg] = useState(false);
  const [confirmDeletePromoId, setConfirmDeletePromoId] = useState<string | null>(null);
  const [bulkPromoDrafts, setBulkPromoDrafts] = useState<BulkPromoDraft[]>([]);
  const [uploadingBulkPromos, setUploadingBulkPromos] = useState(false);
  const [savingBulkPromos, setSavingBulkPromos] = useState(false);

  const [bulkProductsOpen, setBulkProductsOpen] = useState(false);
  const [bulkProductsDraft, setBulkProductsDraft] = useState<BulkProductDraft[]>([]);
  const [bulkDefaultCategory, setBulkDefaultCategory] = useState<CategoryName>('Fashion & Accessories');
  const [bulkDefaultPrice, setBulkDefaultPrice] = useState('25000');
  const [bulkDefaultStock, setBulkDefaultStock] = useState('10');
  const [uploadingBulkProductImgs, setUploadingBulkProductImgs] = useState(false);
  const [savingBulkProducts, setSavingBulkProducts] = useState(false);

  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(settings);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifDropdownRef = useRef<HTMLDivElement>(null);
  const [editingCat, setEditingCat] = useState<Category | null>(null);

  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [reviewRatingFilter, setReviewRatingFilter] = useState<number>(0);
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [replyDraftText, setReplyDraftText] = useState('');
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);
  const [moderatingReviewId, setModeratingReviewId] = useState<string | null>(null);

  useEffect(() => {
    setBannerDraft(banner);
  }, [banner]);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  useEffect(() => {
    if (isAdmin && tab === 'customers') {
      void fetchAllCustomers();
    }
    if (isAdmin && tab === 'reviews') {
      void fetchAllReviews();
    }
  }, [isAdmin, tab, fetchAllCustomers, fetchAllReviews]);

  const isPaidOrder = (o: Order) =>
    o.paymentStatus === 'Paid - Bank Transfer' ||
    o.paymentStatus === 'Paid' ||
    o.paymentStatus === 'Paid - Paystack' ||
    o.paymentMethod === 'Paystack';
  const isPendingOrder = (o: Order) =>
    o.paymentStatus === 'Awaiting Verification' && o.paymentMethod !== 'Paystack';
  const isRejectedOrder = (o: Order) => o.paymentStatus === 'Payment Rejected';

  const metrics = useMemo(() => {
    const paidOrders = orders.filter((o) => isPaidOrder(o) && o.status !== 'Cancelled');
    const pendingOrders = orders.filter((o) => isPendingOrder(o) && o.status !== 'Cancelled');
    const totalSales = paidOrders.reduce((acc, o) => acc + o.total, 0);
    const lowStock = products.filter((p) => hasAnyLowOrOutColor(p));
    const categoryCounts = CATEGORIES.map((cat) => ({
      name: cat,
      count: products.filter((p) => productHasCategory(p, cat)).length,
      value: products
        .filter((p) => productHasCategory(p, cat))
        .reduce((sum, p) => sum + p.price * Math.max(1, getProductTotalStock(p)), 0),
    }));
    const maxVal = Math.max(1, ...categoryCounts.map((c) => c.value));
    return {
      totalSales,
      totalOrders: orders.length,
      paidCount: paidOrders.length,
      pendingCount: pendingOrders.length,
      totalProducts: products.length,
      lowStock,
      categoryCounts,
      maxVal,
    };
  }, [orders, products]);

  const liveInspectOrder = useMemo(
    () => (inspectOrder ? orders.find((o) => o.id === inspectOrder.id) || inspectOrder : null),
    [inspectOrder, orders]
  );

  // Temporary blob URL generated purely for "Open in New Tab" links (DB always keeps permanent base64 DataURL)
  const inspectReceiptNewTabUrl = useMemo(() => {
    const raw = liveInspectOrder?.receiptImage;
    if (!raw || raw.startsWith('blob:')) return '';
    const blob = dataUrlToBlob(raw);
    return blob ? URL.createObjectURL(blob) : raw;
  }, [liveInspectOrder?.receiptImage]);

  useEffect(() => {
    return () => {
      if (inspectReceiptNewTabUrl && inspectReceiptNewTabUrl.startsWith('blob:')) {
        URL.revokeObjectURL(inspectReceiptNewTabUrl);
      }
    };
  }, [inspectReceiptNewTabUrl]);

  const openReceiptFullscreen = (url: string, orderNumber: string) => {
    setZoomLevel(1);
    setZoomReceipt({
      url,
      orderNumber,
      isPdf: url.startsWith('data:application/pdf'),
    });
  };

  const handleConfirmRejectReceipt = async (order: Order) => {
    const reason =
      rejectionReasonInput.trim() ||
      'Payment could not be verified. Please contact us on WhatsApp.';
    await rejectBankTransferReceipt(order, reason);
    setRejectingOrderId(null);
    setRejectionReasonInput('');
  };

  // Strict Admin Gate
  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 pb-24 text-center">
        <div className="bg-white rounded-3xl border border-pink-100 p-8 shadow-sm space-y-4">
          <div className="w-14 h-14 rounded-full bg-rose-50 text-pink-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950">Admin Access Restricted</h1>
          <p className="text-sm text-zinc-600">
            This management dashboard is strictly reserved for the store owner account (
            <strong>{ADMIN_EMAIL}</strong>).
            {user ? ` Currently signed in as ${user.email}.` : ''}
          </p>
          <button
            type="button"
            onClick={() => navigate('account')}
            className="px-6 py-3 rounded-xl bg-pink-500 text-white text-sm font-semibold hover:bg-pink-600 cursor-pointer"
          >
            Sign In as Store Owner
          </button>
        </div>
      </div>
    );
  }

  const openAddProduct = () => {
    if (!isAdmin) {
      showToast('Only the store admin can add products.', 'error');
      return;
    }
    setIsNewProduct(true);
    setConfirmModalDelete(false);
    setEditingProduct({
      ...EMPTY_PRODUCT,
      id: `prod_${Date.now()}`,
      categories: ['Fashion & Accessories'],
      images: [],
    });
    setPriceInput('25000');
    setOldPriceInput('32000');
    setStockInput('15');
    setSizesInput('S, M, L, XL');
    setColorsInput('Pink, Black, White');
    setColorVariantsDraft([]);
    setExpandedColorSizes({});
    setNewImageUrl('');
  };

  const openEditProduct = (p: Product) => {
    if (!isAdmin) {
      showToast('Only the store admin can edit products.', 'error');
      return;
    }
    setIsNewProduct(false);
    setConfirmModalDelete(false);
    const cats = getProductCategories(p);
    setEditingProduct({ ...p, category: cats[0], categories: cats });
    setPriceInput(String(p.price ?? 0));
    setOldPriceInput(String(p.oldPrice ?? 0));
    const clonedVariants: ColorVariant[] = (p.colorVariants || []).map((v) => ({
      ...v,
      ...(v.sizeStocks ? { sizeStocks: v.sizeStocks.map((s) => ({ ...s })) } : {}),
    }));
    setColorVariantsDraft(clonedVariants);
    const expanded: Record<string, boolean> = {};
    clonedVariants.forEach((v) => {
      if (v.sizeStocks && v.sizeStocks.length > 0) expanded[v.id] = true;
    });
    setExpandedColorSizes(expanded);
    setStockInput(String(getProductTotalStock(p)));
    setSizesInput(p.sizes.join(', '));
    setColorsInput(p.colors.join(', '));
    setNewImageUrl('');
  };

  const openQuickStock = (p: Product) => {
    if (!isAdmin) {
      showToast('Only the store admin can edit stock.', 'error');
      return;
    }
    setQuickStockProduct(p);
    const clonedVariants: ColorVariant[] = (p.colorVariants || []).map((v) => ({
      ...v,
      ...(v.sizeStocks ? { sizeStocks: v.sizeStocks.map((s) => ({ ...s })) } : {}),
    }));
    setQuickStockVariants(clonedVariants);
    setQuickStockTotal(getProductTotalStock(p));
  };

  const addColorVariantRow = () => {
    const newId = `clr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setColorVariantsDraft((prev) => [
      ...prev,
      {
        id: newId,
        name: '',
        hex: '#EC4899',
        stock: 5,
      },
    ]);
  };

  const importCommaColorsToVariants = () => {
    const names = colorsInput
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    if (names.length === 0) {
      addColorVariantRow();
      return;
    }
    const baseTotal = Math.max(0, Math.floor(Number(stockInput) || 0));
    const perColor = names.length > 0 ? Math.max(1, Math.floor(baseTotal / names.length)) : 5;
    setColorVariantsDraft(
      names.map((name, idx) => ({
        id: `clr_${Date.now()}_${idx}`,
        name,
        hex: guessColorHex(name),
        stock: perColor,
      }))
    );
  };

  const updateColorVariantField = (variantId: string, patch: Partial<ColorVariant>) => {
    setColorVariantsDraft((prev) =>
      prev.map((v) => {
        if (v.id !== variantId) return v;
        const next = { ...v, ...patch };
        if (patch.name !== undefined && (!patch.hex && v.hex === guessColorHex(v.name))) {
          next.hex = guessColorHex(patch.name, v.hex);
        }
        return next;
      })
    );
  };

  const toggleColorSizes = (variant: ColorVariant) => {
    const isCurrentlyOpen = Boolean(
      expandedColorSizes[variant.id] || (variant.sizeStocks && variant.sizeStocks.length > 0)
    );
    if (isCurrentlyOpen) {
      // Collapse and keep total stock as single color stock
      const total = getVariantTotalStock(variant);
      setExpandedColorSizes((prev) => ({ ...prev, [variant.id]: false }));
      setColorVariantsDraft((prev) =>
        prev.map((v) =>
          v.id === variant.id ? { ...v, stock: total, sizeStocks: undefined } : v
        )
      );
      return;
    }

    const baseSizes = sizesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const seedSizes = baseSizes.length > 0 ? baseSizes : ['S', 'M', 'L'];
    const currentStock = Math.max(0, Math.floor(Number(variant.stock) || 0));
    const initialSizeStocks: ColorSizeStock[] = seedSizes.map((size, idx) => ({
      size,
      stock: idx === 0 ? currentStock : 0,
    }));
    setExpandedColorSizes((prev) => ({ ...prev, [variant.id]: true }));
    setColorVariantsDraft((prev) =>
      prev.map((v) =>
        v.id === variant.id
          ? {
              ...v,
              sizeStocks: initialSizeStocks,
              stock: initialSizeStocks.reduce((sum, s) => sum + s.stock, 0),
            }
          : v
      )
    );
  };

  const handleColorPhotoUpload = async (
    variantId: string,
    field: 'image' | 'swatchImage',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !editingProduct) return;
    setUploadingColorId(`${variantId}_${field}`);
    try {
      const url =
        field === 'swatchImage'
          ? await compressImageToDataUrl(file, 160, 0.7)
          : await uploadProductImage(file, editingProduct.id || `prod_${Date.now()}`);
      updateColorVariantField(variantId, { [field]: url });
      showToast(field === 'swatchImage' ? 'Color swatch uploaded' : 'Color photo uploaded', 'success');
    } catch {
      showToast('Could not upload image. Try another photo.', 'error');
    } finally {
      setUploadingColorId(null);
      e.target.value = '';
    }
  };

  const handleProductFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !editingProduct) return;
    const remainingSlots = Math.max(0, 8 - editingProduct.images.length);
    if (remainingSlots === 0) {
      showToast('Maximum of 8 photos reached. Delete one to add another.', 'info');
      e.target.value = '';
      return;
    }
    setUploadingImg(true);
    try {
      const uploadedUrls: string[] = [];
      const count = Math.min(files.length, remainingSlots);
      for (let i = 0; i < count; i++) {
        const url = await uploadProductImage(files[i], editingProduct.id || `prod_${Date.now()}`);
        uploadedUrls.push(url);
      }
      setEditingProduct((prev) =>
        prev ? { ...prev, images: [...prev.images, ...uploadedUrls].slice(0, 8) } : prev
      );
      showToast(`${uploadedUrls.length} photo${uploadedUrls.length > 1 ? 's' : ''} ready`, 'success');
    } catch {
      showToast('Could not process photo. Try another image.', 'error');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const moveProductImage = (index: number, direction: -1 | 1) => {
    if (!editingProduct) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= editingProduct.images.length) return;
    const nextImages = [...editingProduct.images];
    const [moved] = nextImages.splice(index, 1);
    nextImages.splice(targetIndex, 0, moved);
    setEditingProduct({ ...editingProduct, images: nextImages });
  };

  const handleProductVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingProduct) return;
    if (!file.type.startsWith('video/') && !/\.mp4$/i.test(file.name)) {
      showToast('Please select an MP4 video file.', 'error');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PRODUCT_VIDEO_BYTES) {
      showToast('Video must be 50MB or smaller.', 'error');
      e.target.value = '';
      return;
    }
    setUploadingVideo(true);
    setVideoUploadProgress(0);
    try {
      const url = await uploadProductVideo(
        file,
        editingProduct.id || `prod_${Date.now()}`,
        (pct) => setVideoUploadProgress(pct)
      );
      setEditingProduct((prev) => (prev ? { ...prev, videoUrl: url } : prev));
      showToast('Product video uploaded!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not upload video. You can paste a YouTube, TikTok, or Instagram link.',
        'error'
      );
    } finally {
      setUploadingVideo(false);
      setVideoUploadProgress(0);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('Only the store admin can add or edit products.', 'error');
      return;
    }
    if (!editingProduct || savingProduct || uploadingImg || uploadingVideo || uploadingColorId) return;
    const parsedPrice = Number(priceInput);
    const parsedOldPrice = oldPriceInput.trim() === '' ? parsedPrice : Number(oldPriceInput);
    const parsedStock = Number(stockInput);

    if (!editingProduct.name.trim()) {
      showToast('Please enter a product name', 'error');
      return;
    }
    const selectedCategories = (editingProduct.categories || []).slice(0, 3);
    if (selectedCategories.length === 0) {
      showToast('Please select at least 1 category (up to 3)', 'error');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      showToast('Please enter a valid price', 'error');
      return;
    }

    // Validate color variants if any rows exist
    if (colorVariantsDraft.length > 0 && colorVariantsDraft.some((v) => !v.name.trim())) {
      showToast('Please enter a name for every color or remove empty color rows', 'error');
      return;
    }

    const normalizedVariants = normalizeColorVariants(colorVariantsDraft);
    const computedTotalStock =
      normalizedVariants.length > 0
        ? normalizedVariants.reduce((sum, v) => sum + getVariantTotalStock(v), 0)
        : Number.isNaN(parsedStock)
        ? 0
        : Math.max(0, Math.floor(parsedStock));

    const parsedSizes = sizesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedColors =
      normalizedVariants.length > 0
        ? normalizedVariants.map((v) => v.name)
        : colorsInput
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean);

    setSavingProduct(true);
    try {
      await saveProduct(
        {
          ...editingProduct,
          category: selectedCategories[0],
          categories: selectedCategories,
          price: parsedPrice,
          oldPrice: Number.isNaN(parsedOldPrice) ? parsedPrice : parsedOldPrice,
          stock: computedTotalStock,
          sizes: parsedSizes.length > 0 ? parsedSizes : ['One Size'],
          colors: parsedColors.length > 0 ? parsedColors : ['Pink'],
          colorVariants: normalizedVariants,
          images:
            editingProduct.images.length > 0
              ? editingProduct.images
              : [BRAND_LOGO_URL],
        },
        isNewProduct
      );
      setEditingProduct(null);
      setColorVariantsDraft([]);
      setExpandedColorSizes({});
      setNewImageUrl('');
      setSizesInput('S, M, L, XL');
      setColorsInput('Pink, Black, White');
      setTab('products');
    } catch {
      // Error toast is already surfaced by saveProduct; keep form open so edits are preserved
    } finally {
      setSavingProduct(false);
    }
  };

  const handleBannerImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const url = await uploadProductImage(file, 'hero-banner');
      setBannerDraft((prev) => ({ ...prev, image: url }));
      showToast('Banner image ready — click Save Banner to publish', 'info');
    } finally {
      setUploadingImg(false);
    }
  };

  const resetPromoDraft = () => {
    setPromoDraft({
      id: '',
      title: '',
      subtitle: '',
      buttonText: 'Shop Now',
      buttonLink: 'All',
      imageUrl: DEFAULT_PROMO_IMAGE,
      startsAt: '',
      endsAt: '',
      isActive: true,
    });
  };

  const toLocalDateTimeInput = (iso?: string): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  };

  const handlePromoImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPromoImg(true);
    try {
      const compressed = await compressImageToDataUrl(file, 720, 0.82);
      setPromoDraft((prev) => ({ ...prev, imageUrl: compressed }));
      showToast('Promo image attached — click Save Promo Banner to publish', 'info');
    } catch {
      showToast('Could not read promo image file.', 'error');
    } finally {
      setUploadingPromoImg(false);
    }
  };

  const handleSavePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoDraft.title.trim()) {
      showToast('Promo title is required.', 'error');
      return;
    }
    setSavingPromo(true);
    try {
      const startsAtIso =
        promoDraft.startsAt && promoDraft.startsAt.trim()
          ? new Date(promoDraft.startsAt).toISOString()
          : '';
      const endsAtIso =
        promoDraft.endsAt && promoDraft.endsAt.trim()
          ? new Date(promoDraft.endsAt).toISOString()
          : '';
      const ok = await savePromo({
        ...promoDraft,
        startsAt: startsAtIso || undefined,
        endsAt: endsAtIso || undefined,
      });
      if (ok && !promoDraft.id) {
        resetPromoDraft();
      }
    } finally {
      setSavingPromo(false);
    }
  };

  const handleBulkPromoImagesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingBulkPromos(true);
    try {
      const nextItems: BulkPromoDraft[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const compressed = await compressImageToDataUrl(f, 720, 0.82);
        nextItems.push({
          key: `bp_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          title: titleFromFilename(f.name) || `Special Promo ${i + 1}`,
          subtitle: 'Limited time offer — shop smart & live stylish.',
          buttonText: 'Shop Now',
          buttonLink: 'All',
          imageUrl: compressed,
          isActive: true,
        });
      }
      setBulkPromoDrafts((prev) => [...prev, ...nextItems]);
      showToast(`${nextItems.length} promo image${nextItems.length > 1 ? 's' : ''} ready below`, 'success');
    } catch {
      showToast('Could not read selected promo images.', 'error');
    } finally {
      setUploadingBulkPromos(false);
    }
  };

  const handlePublishBulkPromos = async () => {
    if (bulkPromoDrafts.length === 0 || savingBulkPromos) return;
    const ready = bulkPromoDrafts.filter((d) => d.title.trim().length > 0);
    if (ready.length === 0) {
      showToast('Please enter a title for at least one promo.', 'error');
      return;
    }
    setSavingBulkPromos(true);
    try {
      const saved = await savePromosBulk(
        ready.map((item, idx) => ({
          id: `promo_${Date.now()}_${idx}`,
          title: item.title.trim(),
          subtitle: item.subtitle.trim(),
          buttonText: item.buttonText.trim() || 'Shop Now',
          buttonLink: item.buttonLink.trim() || 'All',
          imageUrl: item.imageUrl || DEFAULT_PROMO_IMAGE,
          isActive: item.isActive,
        }))
      );
      if (saved > 0) {
        setBulkPromoDrafts([]);
      }
    } finally {
      setSavingBulkPromos(false);
    }
  };

  const createEmptyBulkCard = (overrides?: Partial<BulkProductDraft>): BulkProductDraft => ({
    key: `bulk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    price: bulkDefaultPrice || '25000',
    oldPrice: '',
    category: bulkDefaultCategory,
    stock: bulkDefaultStock || '10',
    sizes: 'S, M, L, XL',
    colors: 'Pink, Black, White',
    description: 'Curated luxury piece from House of Omotuns.',
    imageUrl: '',
    ...overrides,
  });

  const openBulkProductsModal = () => {
    if (bulkProductsDraft.length === 0) {
      setBulkProductsDraft([createEmptyBulkCard()]);
    }
    setBulkProductsOpen(true);
  };

  const handleBulkProductImagesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingBulkProductImgs(true);
    try {
      const createdCards: BulkProductDraft[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const url = await uploadProductImage(file, `bulk_${Date.now()}_${i}`);
        createdCards.push(
          createEmptyBulkCard({
            name: titleFromFilename(file.name),
            imageUrl: url,
          })
        );
      }
      setBulkProductsDraft((prev) => {
        const cleaned = prev.filter((item) => item.name.trim() !== '' || item.imageUrl.trim() !== '');
        return [...cleaned, ...createdCards];
      });
      showToast(`${createdCards.length} product card${createdCards.length > 1 ? 's' : ''} created from photos`, 'success');
    } catch {
      showToast('Could not process one or more product images.', 'error');
    } finally {
      setUploadingBulkProductImgs(false);
    }
  };

  const handleBulkSingleCardImageUpload = async (
    cardKey: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBulkProductImgs(true);
    try {
      const url = await uploadProductImage(file, cardKey);
      setBulkProductsDraft((prev) =>
        prev.map((c) => (c.key === cardKey ? { ...c, imageUrl: url, name: c.name || titleFromFilename(file.name) } : c))
      );
    } catch {
      showToast('Could not upload photo.', 'error');
    } finally {
      setUploadingBulkProductImgs(false);
    }
  };

  const handleBulkCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseCsvRows(text);
      if (rows.length === 0) {
        showToast('CSV file is empty.', 'error');
        return;
      }
      const headerLower = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ''));
      const hasHeader =
        headerLower.includes('name') ||
        headerLower.includes('title') ||
        headerLower.includes('price');
      const dataRows = hasHeader ? rows.slice(1) : rows;
      const colIndex = (aliases: string[], fallbackIdx: number) => {
        if (!hasHeader) return fallbackIdx;
        const found = headerLower.findIndex((h) => aliases.includes(h));
        return found >= 0 ? found : fallbackIdx;
      };

      const nameIdx = colIndex(['name', 'productname', 'title'], 0);
      const priceIdx = colIndex(['price', 'amount', 'ngn'], 1);
      const oldPriceIdx = colIndex(['oldprice', 'old_price', 'compareprice'], 2);
      const catIdx = colIndex(['category', 'cat'], 3);
      const stockIdx = colIndex(['stock', 'qty', 'quantity'], 4);
      const descIdx = colIndex(['description', 'desc'], 5);
      const imgIdx = colIndex(['imageurl', 'image_url', 'image', 'photo'], 6);
      const sizesIdx = colIndex(['sizes', 'size'], 7);
      const colorsIdx = colIndex(['colors', 'color'], 8);

      const imported: BulkProductDraft[] = dataRows
        .map((cols, idx) => {
          const name = (cols[nameIdx] || '').trim();
          if (!name) return null;
          const rawPrice = (cols[priceIdx] || '').replace(/[^0-9.]/g, '');
          const rawOld = (cols[oldPriceIdx] || '').replace(/[^0-9.]/g, '');
          const rawStock = (cols[stockIdx] || '').replace(/[^0-9]/g, '');
          return {
            key: `csv_${Date.now()}_${idx}`,
            name,
            price: rawPrice || bulkDefaultPrice || '25000',
            oldPrice: rawOld || '',
            category: normalizeCategoryName(cols[catIdx] || bulkDefaultCategory),
            stock: rawStock || bulkDefaultStock || '10',
            description: (cols[descIdx] || '').trim() || 'Curated luxury piece from House of Omotuns.',
            imageUrl: (cols[imgIdx] || '').trim(),
            sizes: (cols[sizesIdx] || '').trim() || 'S, M, L, XL',
            colors: (cols[colorsIdx] || '').trim() || 'Pink, Black, White',
          };
        })
        .filter((x): x is BulkProductDraft => Boolean(x));

      if (imported.length === 0) {
        showToast('No product rows found in CSV.', 'error');
        return;
      }

      setBulkProductsDraft((prev) => {
        const cleaned = prev.filter((item) => item.name.trim() !== '' || item.imageUrl.trim() !== '');
        return [...cleaned, ...imported];
      });
      showToast(`Loaded ${imported.length} products from CSV — review and publish!`, 'success');
    } catch {
      showToast('Could not read CSV file.', 'error');
    }
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'name,price,old_price,category,stock,description,image_url,sizes,colors',
      '"Blush Leather Handbag",35000,45000,"Fashion & Accessories",12,"Structured blush handbag with gold clasp","",One Size,"Blush Pink,Black"',
      '"Digital Air Fryer 6L",68000,79000,"Home & Kitchen Utensils & Appliances",8,"Oil-free digital touchscreen air fryer","",6L,"Black,Gold"',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'house_of_omotuns_bulk_products_template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePublishBulkProducts = async () => {
    if (savingBulkProducts || uploadingBulkProductImgs) return;
    const valid = bulkProductsDraft.filter((c) => c.name.trim().length > 0);
    if (valid.length === 0) {
      showToast('Add at least one product with a name first.', 'error');
      return;
    }
    setSavingBulkProducts(true);
    try {
      const payload: Array<Omit<Product, 'createdAt' | 'updatedAt'>> = valid.map((c, idx) => {
        const priceNum = Math.max(0, Number(c.price) || 0);
        const oldNum = c.oldPrice.trim() ? Math.max(priceNum, Number(c.oldPrice) || priceNum) : priceNum;
        const stockNum = Math.max(0, Math.floor(Number(c.stock) || 0));
        const sizes = c.sizes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const colors = c.colors
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          id: `prod_${Date.now()}_${idx}`,
          name: c.name.trim(),
          category: c.category,
          price: priceNum,
          oldPrice: oldNum,
          stock: stockNum,
          sizes: sizes.length > 0 ? sizes : ['One Size'],
          colors: colors.length > 0 ? colors : ['Pink'],
          colorVariants: [],
          images: c.imageUrl.trim() ? [c.imageUrl.trim()] : [BRAND_LOGO_URL],
          videoUrl: '',
          description: c.description.trim() || 'Curated luxury piece from House of Omotuns.',
          isFlashSale: c.category === 'Flash Deals',
          isTrending: true,
          isBestSeller: false,
          isNewArrival: true,
          isVisible: true,
          ratingAvg: 5,
          reviewCount: 0,
        };
      });
      await saveProductsBulk(payload);
      setBulkProductsOpen(false);
      setBulkProductsDraft([]);
      setTab('products');
    } catch {
      // Error surfaced via toast
    } finally {
      setSavingBulkProducts(false);
    }
  };

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: `Products (${products.length})`, icon: Package },
    { id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingBag },
    { id: 'reviews', label: `Reviews (${reviews.length})`, icon: Star },
    { id: 'categories', label: 'Categories', icon: FolderKanban },
    {
      id: 'promos',
      label: promos.length > 0 ? `Promo Banners (${promos.length})` : 'Promo Banners',
      icon: Megaphone,
    },
    { id: 'banners', label: 'Hero Banner', icon: ImageIcon },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ] as const;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 overflow-x-hidden">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Luxury Admin Sidebar with 40px Exact Logo */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-[#0A0A0A] text-white rounded-3xl p-5 border border-[#D4AF37]/40 sticky top-24">
          <div className="flex items-center gap-3 pb-4 border-b border-[#D4AF37]/25">
            <img
              src={BRAND_LOGO_URL}
              alt="House of Omotuns"
              referrerPolicy="no-referrer"
              className="w-[40px] h-[40px] rounded-full object-contain bg-[#0A0A0A] ring-1 ring-[#D4AF37] shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-white truncate">
                House of Omotuns
              </p>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#D4AF37]">
                Admin Console
              </p>
            </div>
          </div>

          <nav className="mt-4 space-y-1.5" aria-label="Admin sidebar navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'text-zinc-300 hover:bg-white/10 hover:text-[#D4AF37]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 pt-4 border-t border-[#D4AF37]/25 text-[11px] text-zinc-400">
            <p className="text-[#D4AF37] font-semibold">Super Admin</p>
            <p className="truncate mt-0.5">{ADMIN_EMAIL}</p>
          </div>
        </aside>

        <div className="flex-1 min-w-0 w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#D4AF37]/30">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={BRAND_LOGO_URL}
                alt="House of Omotuns"
                referrerPolicy="no-referrer"
                className="lg:hidden w-[40px] h-[40px] rounded-full object-contain bg-[#0A0A0A] ring-1 ring-[#D4AF37] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#9A7210]">
                  Super Admin Console
                </p>
                <h1 className="font-display text-xl sm:text-3xl font-semibold text-[#0A0A0A] truncate">
                  House of Omotuns Manager
                </h1>
              </div>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                <div className="relative" ref={notifDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setNotifOpen((prev) => !prev)}
                    aria-label={`Order notifications (${unreadNotificationCount} unread)`}
                    className="relative min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white border border-pink-200 text-[#0A0A0A] hover:border-[#D4AF37] hover:bg-[#FFF1F2] inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Bell className="w-5 h-5" />
                    {unreadNotificationCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center tabular-nums shadow-sm">
                        {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 max-w-sm rounded-2xl bg-white border border-pink-200 shadow-2xl z-50 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#FFF1F2]/70 border-b border-pink-100">
                        <div>
                          <p className="text-xs font-bold text-[#0A0A0A]">Order Notifications</p>
                          <p className="text-[11px] text-zinc-500">
                            {unreadNotificationCount > 0
                              ? `${unreadNotificationCount} unread`
                              : 'All caught up'}
                          </p>
                        </div>
                        {unreadNotificationCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void markAllNotificationsRead()}
                            className="text-[11px] font-semibold text-[#EC4899] hover:text-[#9A7210] cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>

                      <div className="max-h-80 overflow-y-auto divide-y divide-pink-50">
                        {adminNotifications.length === 0 ? (
                          <div className="p-5 text-center text-xs text-zinc-500">
                            No order notifications yet. New orders will appear here automatically.
                          </div>
                        ) : (
                          adminNotifications.map((notif: AdminNotification) => (
                            <button
                              key={notif.id}
                              type="button"
                              onClick={() => {
                                void markNotificationRead(notif.id);
                                setNotifOpen(false);
                                setTab('orders');
                                const matchedOrder = orders.find(
                                  (o) =>
                                    o.id === notif.orderId ||
                                    o.orderNumber === notif.orderId ||
                                    (notif.title && notif.title.includes(o.orderNumber))
                                );
                                if (matchedOrder) {
                                  setInspectOrder(matchedOrder);
                                } else if (notif.orderId) {
                                  setOrderSearch(notif.orderId);
                                }
                              }}
                              className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                                notif.isRead
                                  ? 'bg-white hover:bg-zinc-50'
                                  : 'bg-rose-50/70 hover:bg-rose-100/70'
                              }`}
                            >
                              <span
                                className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                  notif.isRead ? 'bg-zinc-300' : 'bg-rose-600'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-xs leading-snug ${
                                    notif.isRead
                                      ? 'font-medium text-zinc-700'
                                      : 'font-bold text-[#0A0A0A]'
                                  }`}
                                >
                                  {notif.message || notif.title}
                                </p>
                                <p className="text-[11px] text-zinc-400 mt-1">
                                  {formatDateTime(notif.createdAt)}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={openBulkProductsModal}
                  className="min-h-[44px] px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-xs sm:text-sm font-semibold hover:bg-[#18181B] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>Add Multiple Products</span>
                </button>
                <button
                  type="button"
                  onClick={openAddProduct}
                  className="min-h-[44px] px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#EC4899] text-white text-xs sm:text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Add Product</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile / Tablet Admin Navigation Tabs */}
          <div className="lg:hidden flex items-center gap-2 mt-4 mb-5 overflow-x-auto pb-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    tab === item.id
                      ? 'bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/50'
                      : 'bg-[#FFF1F2] text-[#0A0A0A] hover:bg-[#FCE7F3]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

      {/* 1. OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-8 mt-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-[#D4AF37]/40 p-5">
              <p className="text-xs font-medium text-zinc-500">Total Revenue</p>
              <p className="mt-2 text-2xl font-bold text-[#9A7210] tabular-nums">
                {formatNaira(metrics.totalSales)}
              </p>
              <p className="mt-1 text-xs text-emerald-700 font-medium">Paid orders only</p>
            </div>

            <div className="rounded-2xl bg-white border border-pink-100 p-5">
              <p className="text-xs font-medium text-zinc-500">Total Orders</p>
              <p className="mt-2 text-2xl font-bold text-[#0A0A0A] tabular-nums">
                {metrics.totalOrders}
              </p>
              <p className="mt-1 text-xs text-zinc-500">All recorded orders</p>
            </div>

            <div className="rounded-2xl bg-white border border-emerald-200 p-5">
              <p className="text-xs font-medium text-zinc-500">Paid Orders</p>
              <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
                {metrics.paidCount}
              </p>
              <p className="mt-1 text-xs text-emerald-600 font-medium">Verified Bank Transfers</p>
            </div>

            <div className="rounded-2xl bg-white border border-amber-200 p-5">
              <p className="text-xs font-medium text-zinc-500">Awaiting Verification</p>
              <p className="mt-2 text-2xl font-bold text-amber-600 tabular-nums">
                {metrics.pendingCount}
              </p>
              <p className="mt-1 text-xs text-amber-700 font-medium">Receipts pending review</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white border border-pink-100 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-500">Catalog Products</p>
                <p className="mt-1 text-xl font-bold text-[#0A0A0A] tabular-nums">
                  {metrics.totalProducts}
                </p>
              </div>
              <span className="text-xs text-[#EC4899] font-semibold">7 categories</span>
            </div>
            <div className="rounded-2xl bg-white border border-[#D4AF37]/30 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-500">Low Stock Alerts</p>
                <p className="mt-1 text-xl font-bold text-[#9A7210] tabular-nums">
                  {metrics.lowStock.length}
                </p>
              </div>
              <span className="text-xs text-zinc-500">≤ 5 units left</span>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Inventory Value by Category Chart */}
            <div className="lg:col-span-7 bg-white rounded-3xl border border-pink-100 p-6">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#EC4899]" />
                  <h2 className="font-display text-lg font-semibold text-[#0A0A0A]">
                    Inventory Value by Category
                  </h2>
                </div>
                <span className="text-xs text-[#9A7210] font-semibold">Live Catalog</span>
              </div>
              <div className="space-y-3.5">
                {metrics.categoryCounts.map((c) => {
                  const pct = Math.max(4, Math.round((c.value / metrics.maxVal) * 100));
                  return (
                    <div key={c.name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-zinc-800">
                          {c.name} ({c.count})
                        </span>
                        <span className="font-semibold text-[#0A0A0A] tabular-nums">
                          {formatNaira(c.value)}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#FFF1F2] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#EC4899] to-[#D4AF37]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Low Stock Alerts */}
            <div className="lg:col-span-5 bg-white rounded-3xl border border-pink-100 p-6">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                <h2 className="font-display text-lg font-semibold text-zinc-900">Low Stock Watch</h2>
              </div>
              {metrics.lowStock.length === 0 ? (
                <p className="text-sm text-zinc-500">All products &amp; colors have healthy inventory levels.</p>
              ) : (
                <div className="space-y-3">
                  {metrics.lowStock.map((p) => {
                    const totalQty = getProductTotalStock(p);
                    const hasColors = hasColorVariants(p);
                    return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 py-2 border-b border-pink-50 last:border-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={p.images[0]}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover bg-rose-50 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 truncate">{p.name}</p>
                          <p className="text-[11px] text-amber-700 font-medium tabular-nums truncate">
                            {hasColors ? formatColorStockSummary(p) : `${totalQty} remaining`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openQuickStock(p)}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-pink-600 text-xs font-semibold hover:bg-pink-100 cursor-pointer shrink-0"
                      >
                        Edit Stock
                      </button>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. PRODUCTS MANAGER */}
      {tab === 'products' && (
        <div className="mt-4 sm:mt-6 space-y-4">
          {isAdmin && (
            <div className="grid grid-cols-2 md:flex md:items-center gap-2.5">
              <button
                type="button"
                onClick={openAddProduct}
                className="min-h-[46px] px-4 rounded-2xl bg-[#EC4899] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
              <button
                type="button"
                onClick={openBulkProductsModal}
                className="min-h-[46px] px-4 rounded-2xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm hover:bg-zinc-900 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Add Multiple Products</span>
              </button>
            </div>
          )}

          {products.length === 0 ? (
            <div className="bg-white rounded-3xl border border-pink-100 p-8 sm:p-12 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#FFF1F2] text-[#EC4899] flex items-center justify-center mx-auto">
                <Package className="w-7 h-7" />
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
                  No products in your store yet
                </h2>
                <p className="text-xs sm:text-sm text-zinc-500 mt-1 max-w-md mx-auto">
                  Add a single item or upload multiple product photos or a CSV at once.
                </p>
              </div>
              {isAdmin && (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={openAddProduct}
                    className="min-h-[46px] px-6 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Your First Product</span>
                  </button>
                  <button
                    type="button"
                    onClick={openBulkProductsModal}
                    className="min-h-[46px] px-6 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-sm font-semibold hover:bg-zinc-900 transition-colors inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Add Multiple Products</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>

          {/* Mobile Product Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {products.map((p) => {
              const totalQty = getProductTotalStock(p);
              const variants = p.colorVariants || [];
              const outVariants = variants.filter((v) => getVariantTotalStock(v) <= 0);
              const lowVariants = variants.filter((v) => {
                const q = getVariantTotalStock(v);
                return q > 0 && q <= 2;
              });
              return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-pink-100 p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={p.images[0]}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover bg-rose-50 shrink-0 border border-pink-100"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm text-zinc-950 leading-snug">{p.name}</p>
                      <button
                        type="button"
                        onClick={() => void toggleProductVisibility(p)}
                        aria-label={p.isVisible ? 'Hide product' : 'Show product'}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-600 bg-zinc-50 hover:bg-zinc-100 cursor-pointer shrink-0"
                      >
                        {p.isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">{getProductCategories(p).join(', ')}</p>
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-bold text-sm text-[#9A7210] tabular-nums">
                          {formatNaira(p.price)}
                        </span>
                        {p.oldPrice > p.price && (
                          <span className="text-[11px] text-zinc-400 line-through tabular-nums">
                            {formatNaira(p.oldPrice)}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          totalQty <= 0
                            ? 'text-rose-600'
                            : totalQty <= 5
                            ? 'text-amber-600'
                            : 'text-zinc-700'
                        }`}
                      >
                        Total: {totalQty}
                      </span>
                    </div>

                    {variants.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        <p className="text-[11px] font-medium text-zinc-700 bg-rose-50/70 border border-pink-100 rounded-lg px-2.5 py-1.5 leading-relaxed">
                          {formatColorStockSummary(p)}
                        </p>
                        {(outVariants.length > 0 || lowVariants.length > 0) && (
                          <div className="flex flex-wrap gap-1.5">
                            {outVariants.map((v) => (
                              <span
                                key={v.id}
                                className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold"
                              >
                                {v.name} Out of Stock
                              </span>
                            ))}
                            {lowVariants.map((v) => (
                              <span
                                key={v.id}
                                className="px-2 py-0.5 rounded-md bg-orange-500 text-white text-[10px] font-bold"
                              >
                                {v.name} Low Stock - {getVariantTotalStock(v)} left
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-pink-50">
                  <button
                    type="button"
                    onClick={() => openQuickStock(p)}
                    className="min-h-[44px] px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold hover:bg-amber-100 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>Edit Stock</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditProduct(p)}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-rose-50 text-pink-700 text-xs font-semibold hover:bg-pink-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Edit</span>
                  </button>
                  {confirmDeleteId === p.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteProduct(p.id);
                          setConfirmDeleteId(null);
                        }}
                        className="flex-1 min-h-[44px] px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      className="min-h-[44px] px-3 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>

          {/* Desktop Product Table */}
          <div className="hidden md:block bg-white rounded-3xl border border-pink-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-rose-50/70 border-b border-pink-100 text-xs text-zinc-600">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">Photo</th>
                    <th className="py-3.5 px-4 font-semibold">Name &amp; Color Variants</th>
                    <th className="py-3.5 px-4 font-semibold">Category</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Price</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Stock</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pink-50">
                  {products.map((p) => {
                    const totalQty = getProductTotalStock(p);
                    const variants = p.colorVariants || [];
                    const outVariants = variants.filter((v) => getVariantTotalStock(v) <= 0);
                    const lowVariants = variants.filter((v) => {
                      const q = getVariantTotalStock(v);
                      return q > 0 && q <= 2;
                    });
                    return (
                    <tr key={p.id} className="hover:bg-rose-50/20">
                      <td className="py-3 px-4 w-16 align-top">
                        <img
                          src={p.images[0]}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover bg-rose-50 border border-pink-100 shrink-0"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="min-w-0">
                          <p className="font-semibold text-zinc-900 truncate max-w-[260px]">{p.name}</p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                            <span className={p.isVisible ? 'text-emerald-700 font-semibold' : 'text-zinc-400'}>
                              {p.isVisible ? 'Visible' : 'Hidden'}
                            </span>
                            <span className="text-zinc-300">·</span>
                            <span className="text-zinc-400">
                              {p.isFlashSale ? 'Flash Sale' : p.isTrending ? 'Trending' : 'Standard'}
                            </span>
                          </div>
                          {variants.length > 0 && (
                            <div className="mt-1.5 space-y-1">
                              <p className="text-[11px] text-zinc-600 font-medium">
                                {formatColorStockSummary(p)}
                              </p>
                              {(outVariants.length > 0 || lowVariants.length > 0) && (
                                <div className="flex flex-wrap gap-1">
                                  {outVariants.map((v) => (
                                    <span
                                      key={v.id}
                                      className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold"
                                    >
                                      {v.name} Out of Stock
                                    </span>
                                  ))}
                                  {lowVariants.map((v) => (
                                    <span
                                      key={v.id}
                                      className="px-2 py-0.5 rounded bg-orange-500 text-white text-[10px] font-bold"
                                    >
                                      {v.name} Low Stock - {getVariantTotalStock(v)} left
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-zinc-600">
                        {getProductCategories(p).join(', ')}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <p className="font-bold text-[#9A7210]">{formatNaira(p.price)}</p>
                        {p.oldPrice > p.price && (
                          <p className="text-[11px] text-zinc-400 line-through">{formatNaira(p.oldPrice)}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <span
                          className={
                            totalQty <= 0
                              ? 'text-rose-600 font-bold'
                              : totalQty <= 5
                              ? 'text-amber-600 font-semibold'
                              : 'text-zinc-700 font-semibold'
                          }
                        >
                          {totalQty}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openQuickStock(p)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Edit Stock
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleProductVisibility(p)}
                            title={p.isVisible ? 'Hide product' : 'Show product'}
                            className="min-h-[36px] min-w-[36px] p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                          >
                            {p.isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-50 text-pink-700 hover:bg-pink-100 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          {confirmDeleteId === p.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteProduct(p.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[36px] px-2 py-1.5 rounded-lg border border-zinc-200 text-xs text-zinc-600 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
            </>
          )}
        </div>
      )}

      {/* 3. ORDERS MANAGER */}
      {tab === 'orders' && (() => {
        const searchTerm = orderSearch.trim().toLowerCase();
        const matchesFilter = (o: Order) => {
          if (orderFilter === 'Awaiting Verification') return isPendingOrder(o);
          if (orderFilter === 'Paid') return isPaidOrder(o);
          if (orderFilter === 'Processing') return o.status === 'Processing';
          if (orderFilter === 'Shipped') return o.status === 'Shipped';
          if (orderFilter === 'Delivered') return o.status === 'Delivered';
          if (orderFilter === 'Ready for Pickup') return o.status === 'Ready for Pickup';
          return true;
        };

        const filteredOrders = orders.filter((o) => {
          if (!matchesFilter(o)) return false;
          if (!searchTerm) return true;
          return (
            o.orderNumber.toLowerCase().includes(searchTerm) ||
            o.customerName.toLowerCase().includes(searchTerm) ||
            o.customerEmail.toLowerCase().includes(searchTerm) ||
            o.customerPhone.toLowerCase().includes(searchTerm) ||
            (o.recipientName || '').toLowerCase().includes(searchTerm) ||
            (o.orderNote || '').toLowerCase().includes(searchTerm) ||
            o.id.toLowerCase().includes(searchTerm)
          );
        });

        const counts = {
          All: orders.length,
          'Awaiting Verification': orders.filter(isPendingOrder).length,
          Paid: orders.filter(isPaidOrder).length,
          Processing: orders.filter((o) => o.status === 'Processing').length,
          Shipped: orders.filter((o) => o.status === 'Shipped').length,
          Delivered: orders.filter((o) => o.status === 'Delivered').length,
          'Ready for Pickup': orders.filter((o) => o.status === 'Ready for Pickup').length,
        };

        const DELIVERY_STATUSES: OrderStatus[] = [
          'Ordered',
          'Processing',
          'Shipped',
          'Out for Delivery',
          'Ready for Pickup',
          'Picked Up',
          'Delivered',
          'Cancelled',
        ];

        const paymentBadgeClass = (order: Order) => {
          if (isPendingOrder(order)) return 'bg-amber-100 text-amber-800 border-amber-300';
          if (isRejectedOrder(order)) return 'bg-rose-100 text-rose-800 border-rose-300';
          return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        };

        return (
        <div className="mt-4 sm:mt-6 space-y-4">
          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#9A7210] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Search orders by Order ID, Customer Name, Email, or Phone..."
              aria-label="Search orders"
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-pink-200 bg-white text-sm text-[#0A0A0A] focus:outline-none focus:border-[#EC4899]"
            />
          </div>

          {/* Order Status / Payment Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                'All',
                'Awaiting Verification',
                'Paid',
                'Processing',
                'Shipped',
                'Delivered',
                'Ready for Pickup',
              ] as const
            ).map((filterKey) => {
              const active = orderFilter === filterKey;
              return (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => setOrderFilter(filterKey)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 border ${
                    active
                      ? filterKey === 'Awaiting Verification'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-[#0A0A0A] text-[#D4AF37] border-[#D4AF37]'
                      : 'bg-white text-zinc-700 border-pink-200 hover:bg-rose-50'
                  }`}
                >
                  <span>{filterKey}</span>
                  <span className="tabular-nums opacity-80">({counts[filterKey]})</span>
                </button>
              );
            })}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white rounded-3xl border border-pink-100 p-10 text-center text-sm text-zinc-500">
              {orders.length === 0
                ? 'Customer orders will appear here in real time once placed.'
                : 'No orders match your current filter or search query.'}
            </div>
          ) : (
            <>
              {/* Mobile Order Cards */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {filteredOrders.map((order) => {
                  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
                  const isPdfReceipt = Boolean(
                    order.receiptImage?.startsWith('data:application/pdf')
                  );
                  return (
                  <div
                    key={order.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setInspectOrder(order)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setInspectOrder(order);
                      }
                    }}
                    className="bg-white rounded-2xl border border-pink-100 hover:border-[#D4AF37] p-4 space-y-3 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-mono font-bold text-xs text-zinc-950">{order.orderNumber}</p>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${paymentBadgeClass(order)}`}
                          >
                            {order.paymentStatus}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          {formatDateTime(order.createdAt)} · {itemCount} {itemCount === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                      <span className="font-bold text-sm text-[#9A7210] tabular-nums">
                        {formatNaira(order.total)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 text-xs text-zinc-700">
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900 truncate">{order.customerName}</p>
                        <p className="text-zinc-500 truncate">
                          {order.deliveryMethod} · {order.customerPhone}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">{order.customerEmail}</p>
                      </div>
                      {order.receiptImage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (order.receiptImage) {
                              openReceiptFullscreen(order.receiptImage, order.orderNumber);
                            }
                          }}
                          className="shrink-0 rounded-xl border border-pink-200 bg-rose-50 overflow-hidden w-14 h-14 flex items-center justify-center cursor-pointer"
                          aria-label={`View receipt for ${order.orderNumber}`}
                        >
                          {isPdfReceipt ? (
                            <FileText className="w-6 h-6 text-[#EC4899]" />
                          ) : (
                            <img
                              src={order.receiptImage}
                              alt={`Receipt for ${order.orderNumber}`}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5" onClick={(e) => e.stopPropagation()}>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                          Payment Status
                        </label>
                        <select
                          value={order.paymentStatus}
                          onChange={(e) =>
                            void updateOrderStatus(order.id, order.status, e.target.value as PaymentStatus)
                          }
                          className="w-full min-h-[44px] px-2.5 rounded-xl border border-pink-200 text-xs font-medium bg-white"
                        >
                          <option value="Awaiting Verification">Awaiting Verification</option>
                          <option value="Paid - Bank Transfer">Paid - Bank Transfer</option>
                          <option value="Payment Rejected">Payment Rejected</option>
                          <option value="Paid">Paid</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                          Delivery Status
                        </label>
                        <select
                          value={order.status}
                          onChange={(e) =>
                            void updateOrderStatus(order.id, e.target.value as OrderStatus)
                          }
                          className="w-full min-h-[44px] px-2.5 rounded-xl border border-pink-200 text-xs font-semibold bg-white text-pink-700"
                        >
                          {DELIVERY_STATUSES.map((st) => {
                            const locked =
                              !isPaidOrder(order) &&
                              order.paymentMethod !== 'Paystack' &&
                              st !== 'Ordered' &&
                              st !== 'Cancelled';
                            return (
                              <option key={st} value={st} disabled={locked}>
                                {locked ? `${st} (Verify first)` : st}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
                      {order.status !== 'Cancelled' &&
                        (order.paymentStatus !== 'Paid' || order.status !== 'Delivered') && (
                          <button
                            type="button"
                            onClick={() => void verifyAndConfirmOrder(order)}
                            className="min-h-[42px] w-full px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Verify &amp; Confirm</span>
                          </button>
                        )}
                      {isPendingOrder(order) && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => void verifyBankTransferOrder(order)}
                            className="min-h-[42px] px-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 transition-colors inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verify Only</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setInspectOrder(order);
                              setRejectingOrderId(order.id);
                              setRejectionReasonInput('');
                            }}
                            className="min-h-[42px] px-2.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                          >
                            Reject Receipt
                          </button>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        {order.receiptImage ? (
                          <a
                            href={order.receiptImage}
                            download={getReceiptDownloadFilename(order.orderNumber, order.receiptImage)}
                            className="min-h-[42px] rounded-xl border border-pink-200 bg-white text-zinc-700 text-xs font-semibold hover:bg-rose-50 inline-flex items-center justify-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5 text-[#9A7210]" />
                            <span>Download Receipt</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void sendOrderConfirmationEmail(order, { copyAndOpenMail: true })
                            }
                            className="min-h-[42px] rounded-xl border border-pink-200 bg-white text-zinc-700 text-xs font-semibold hover:bg-rose-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5 text-[#EC4899]" />
                            <span>Resend Email</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectOrder(order)}
                          className="min-h-[42px] rounded-xl bg-rose-50 text-pink-700 text-xs font-semibold hover:bg-pink-100 cursor-pointer"
                        >
                          View Receipt &amp; Details
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>

              {/* Desktop Order Table */}
              <div className="hidden md:block bg-white rounded-3xl border border-pink-100 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-rose-50/70 border-b border-pink-100 text-xs text-zinc-600">
                      <tr>
                        <th className="py-3.5 px-4 font-semibold">Order</th>
                        <th className="py-3.5 px-4 font-semibold">Customer &amp; Delivery</th>
                        <th className="py-3.5 px-4 font-semibold">Items</th>
                        <th className="py-3.5 px-4 font-semibold">Payment &amp; Receipt</th>
                        <th className="py-3.5 px-4 font-semibold text-right">Total</th>
                        <th className="py-3.5 px-4 font-semibold">Delivery Status</th>
                        <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-pink-50">
                      {filteredOrders.map((order) => {
                        const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
                        const isPdfReceipt = Boolean(
                          order.receiptImage?.startsWith('data:application/pdf')
                        );
                        return (
                        <tr
                          key={order.id}
                          onClick={() => setInspectOrder(order)}
                          className="hover:bg-rose-50/40 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4">
                            <p className="font-mono font-semibold text-zinc-900 text-xs">{order.orderNumber}</p>
                            <p className="text-[11px] text-zinc-400">{formatDateTime(order.createdAt)}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-zinc-900">{order.customerName}</p>
                            <p className="text-xs text-zinc-500">
                              {order.deliveryMethod} · {order.customerPhone}
                            </p>
                            <p className="text-[11px] text-zinc-400">{order.customerEmail}</p>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-zinc-700 whitespace-nowrap">
                            {itemCount} {itemCount === 1 ? 'item' : 'items'}
                          </td>
                          <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-2 mb-1">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${paymentBadgeClass(order)}`}
                              >
                                {order.paymentStatus}
                              </span>
                              {order.receiptImage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (order.receiptImage) {
                                      openReceiptFullscreen(order.receiptImage, order.orderNumber);
                                    }
                                  }}
                                  className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#FFF1F2] text-[#EC4899] border border-pink-200 hover:bg-pink-100 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <ZoomIn className="w-3 h-3" />
                                  <span>{isPdfReceipt ? 'PDF' : 'Receipt'}</span>
                                </button>
                              )}
                            </div>
                            <select
                              value={order.paymentStatus}
                              onChange={(e) =>
                                void updateOrderStatus(order.id, order.status, e.target.value as PaymentStatus)
                              }
                              className="h-9 px-2 rounded-lg border border-pink-200 text-xs bg-white"
                            >
                              <option value="Awaiting Verification">Awaiting Verification</option>
                              <option value="Paid - Bank Transfer">Paid - Bank Transfer</option>
                              <option value="Payment Rejected">Payment Rejected</option>
                              <option value="Paid">Paid</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-zinc-950 tabular-nums whitespace-nowrap">
                            {formatNaira(order.total)}
                          </td>
                          <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                            <select
                              value={order.status}
                              onChange={(e) =>
                                void updateOrderStatus(order.id, e.target.value as OrderStatus)
                              }
                              className="h-9 px-2 rounded-lg border border-pink-200 text-xs font-semibold bg-white text-pink-700"
                            >
                              {DELIVERY_STATUSES.map((st) => {
                                const locked =
                                  !isPaidOrder(order) &&
                                  order.paymentMethod !== 'Paystack' &&
                                  st !== 'Ordered' &&
                                  st !== 'Cancelled';
                                return (
                                  <option key={st} value={st} disabled={locked}>
                                    {locked ? `${st} (Verify first)` : st}
                                  </option>
                                );
                              })}
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex flex-col items-end gap-1.5">
                              {order.status !== 'Cancelled' &&
                                (order.paymentStatus !== 'Paid' || order.status !== 'Delivered') && (
                                  <button
                                    type="button"
                                    onClick={() => void verifyAndConfirmOrder(order)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Verify &amp; Confirm
                                  </button>
                                )}
                              {isPendingOrder(order) && (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void verifyBankTransferOrder(order)}
                                    className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-semibold hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Verify Payment
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInspectOrder(order);
                                      setRejectingOrderId(order.id);
                                      setRejectionReasonInput('');
                                    }}
                                    className="px-2 py-1 rounded-lg border border-rose-300 bg-rose-50 text-rose-700 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                              <div className="inline-flex items-center gap-1.5">
                                {order.receiptImage && (
                                  <a
                                    href={order.receiptImage}
                                    download={getReceiptDownloadFilename(
                                      order.orderNumber,
                                      order.receiptImage
                                    )}
                                    title="Download Receipt"
                                    className="px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#FFF1F2] text-[#0A0A0A] text-[11px] font-semibold hover:bg-[#D4AF37] inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <Download className="w-3 h-3 text-[#9A7210]" />
                                    <span>Receipt</span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setInspectOrder(order)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-50 text-pink-600 text-xs font-semibold hover:bg-pink-100 cursor-pointer"
                                >
                                  View
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
        );
      })()}

      {/* 4. CATEGORIES MANAGER */}
      {tab === 'categories' && (
        <div className="mt-4 sm:mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <div key={cat.id} className="bg-white rounded-2xl border border-pink-100 p-4 flex gap-3.5 items-center">
              <img
                src={cat.image}
                alt={cat.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover bg-rose-50 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-sm text-zinc-900">{cat.name}</h3>
                <p className="text-xs text-zinc-500 line-clamp-2 mt-0.5">{cat.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCat({ ...cat })}
                aria-label={`Edit ${cat.name}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-pink-600 bg-rose-50 hover:bg-pink-100 cursor-pointer shrink-0"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 5. PROMO BANNERS MANAGER */}
      {tab === 'promos' && (
        <div className="mt-6 space-y-6">
          {promosTableMissing && (
            <div className="rounded-2xl bg-[#FFF1F2] border border-pink-200 px-4 py-3 text-xs font-medium text-[#0A0A0A]">
              Promo is loading...
            </div>
          )}

          {/* Live Homepage Preview */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#9A7210]">
                Live Banner Preview
              </p>
              <label
                htmlFor="admin-promo-bulk-upload"
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-xs font-semibold hover:bg-zinc-900 inline-flex items-center gap-1.5 cursor-pointer ${
                  uploadingBulkPromos ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingBulkPromos ? 'Loading Promo Images...' : 'Upload Many Promo Images'}
                </span>
                <input
                  id="admin-promo-bulk-upload"
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingBulkPromos}
                  onChange={(e) => void handleBulkPromoImagesSelect(e)}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="rounded-2xl border border-[#D4AF37]/60 bg-gradient-to-r from-[#0A0A0A] via-[#260C18] to-[#BE185D] px-5 py-4 sm:px-7 sm:py-5 flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
                  House of Omotuns Promo
                </p>
                <p className="mt-1 font-display text-lg sm:text-2xl font-bold text-white leading-tight truncate">
                  {promoDraft.title.trim() || 'FREE DELIVERY on Orders Above ₦200,000'}
                </p>
                <p className="mt-1 text-xs text-pink-100/90 line-clamp-1">
                  {promoDraft.subtitle.trim() ||
                    'Shop curated fashion, kitchen appliances, beauty & kiddies essentials.'}
                </p>
                <span className="mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#D4AF37] text-[#0A0A0A] text-xs font-bold">
                  <span>{promoDraft.buttonText.trim() || 'Shop Now'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-xl overflow-hidden border border-[#D4AF37]/60 bg-[#0A0A0A] shrink-0">
                <img
                  src={promoDraft.imageUrl || DEFAULT_PROMO_IMAGE}
                  alt="Promo preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Create / Edit Promo Form */}
            <form
              onSubmit={handleSavePromoSubmit}
              className="lg:col-span-7 bg-white rounded-3xl border border-pink-100 p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-pink-100">
                <h2 className="font-display text-xl font-semibold text-zinc-900">
                  {promoDraft.id ? 'Edit Promo Banner' : 'Create Promo Banner'}
                </h2>
                {promoDraft.id && (
                  <button
                    type="button"
                    onClick={resetPromoDraft}
                    className="text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
                  >
                    + Create New Promo
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Promo Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={promoDraft.title}
                  onChange={(e) => setPromoDraft({ ...promoDraft, title: e.target.value })}
                  placeholder="e.g. FREE DELIVERY on Orders Above ₦200,000"
                  className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-[#EC4899]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Subtitle
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={promoDraft.subtitle}
                  onChange={(e) => setPromoDraft({ ...promoDraft, subtitle: e.target.value })}
                  placeholder="Short promotional line shown beneath the title"
                  className="w-full p-3 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-[#EC4899]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Button Text
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={promoDraft.buttonText}
                    onChange={(e) => setPromoDraft({ ...promoDraft, buttonText: e.target.value })}
                    placeholder="Shop Now"
                    className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-[#EC4899]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Button Link / Category
                  </label>
                  <select
                    value={
                      promoDraft.buttonLink === 'All' ||
                      promoDraft.buttonLink === '/shop' ||
                      (CATEGORIES as readonly string[]).includes(promoDraft.buttonLink)
                        ? promoDraft.buttonLink
                        : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') {
                        setPromoDraft({ ...promoDraft, buttonLink: e.target.value });
                      }
                    }}
                    className="w-full h-11 px-3 rounded-xl border border-pink-200 text-sm bg-white focus:outline-none focus:border-[#EC4899]"
                  >
                    <option value="All">All Items (Homepage Catalog)</option>
                    <option value="/shop">Full Shop Page (/shop)</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        Category: {cat}
                      </option>
                    ))}
                    <option value="__custom__">Custom Link / Path</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Target Link or Category Value
                </label>
                <input
                  type="text"
                  value={promoDraft.buttonLink}
                  onChange={(e) => setPromoDraft({ ...promoDraft, buttonLink: e.target.value })}
                  placeholder="All, Flash Deals, /shop, /product/prod_xxx, or https://..."
                  className="w-full h-10 px-3.5 rounded-xl border border-pink-200 text-xs font-mono focus:outline-none focus:border-[#EC4899]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Start Date/Time (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInput(promoDraft.startsAt)}
                    onChange={(e) => setPromoDraft({ ...promoDraft, startsAt: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-pink-200 text-xs focus:outline-none focus:border-[#EC4899]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    End Date/Time (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInput(promoDraft.endsAt)}
                    onChange={(e) => setPromoDraft({ ...promoDraft, endsAt: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-pink-200 text-xs focus:outline-none focus:border-[#EC4899]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Promo Image
                </label>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <img
                    src={promoDraft.imageUrl || DEFAULT_PROMO_IMAGE}
                    alt="Promo thumbnail"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-xl object-cover border border-pink-100 shrink-0 bg-[#0A0A0A]"
                  />
                  <div className="flex-1 w-full space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="admin-promo-upload"
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-50 border border-pink-200 text-xs font-semibold text-pink-700 hover:bg-pink-100 inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingPromoImg ? 'Processing...' : 'Upload Image'}</span>
                        <input
                          id="admin-promo-upload"
                          type="file"
                          accept="image/*"
                          onChange={handlePromoImageUpload}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setPromoDraft({ ...promoDraft, imageUrl: DEFAULT_PROMO_IMAGE })
                        }
                        className="min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                      >
                        Use Default Art
                      </button>
                    </div>
                    <input
                      type="text"
                      value={promoDraft.imageUrl}
                      onChange={(e) => setPromoDraft({ ...promoDraft, imageUrl: e.target.value })}
                      placeholder="Or paste image URL (https://...)"
                      className="w-full h-9 px-3 rounded-xl border border-pink-200 text-xs focus:outline-none focus:border-[#EC4899]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FFF1F2]/70 border border-pink-100 px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-[#0A0A0A]">Promo Status</p>
                  <p className="text-[11px] text-zinc-600">
                    {promoDraft.isActive
                      ? 'ON — Customers will see this banner on the homepage'
                      : 'OFF — Hidden from customers (falls back to default Free Delivery banner)'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={promoDraft.isActive}
                  onClick={() =>
                    setPromoDraft((prev) => ({ ...prev, isActive: !prev.isActive }))
                  }
                  className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                    promoDraft.isActive
                      ? 'bg-emerald-600 text-white'
                      : 'bg-zinc-200 text-zinc-700'
                  }`}
                >
                  {promoDraft.isActive ? 'Active: ON' : 'Active: OFF'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={savingPromo}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {savingPromo
                    ? 'Saving...'
                    : promoDraft.id
                    ? 'Update Promo Banner'
                    : 'Save Promo Banner'}
                </button>
                {promoDraft.id && (
                  <button
                    type="button"
                    onClick={resetPromoDraft}
                    className="min-h-[46px] px-4 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>

            {/* Bulk Promo Upload Queue (when multiple promo images are selected) */}
          {bulkPromoDrafts.length > 0 && (
            <div className="bg-white rounded-3xl border border-[#D4AF37]/50 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-pink-100">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                    Bulk Promo Upload ({bulkPromoDrafts.length} ready)
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Edit titles, links, and status below, then publish all promos to your homepage carousel.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkPromoDrafts([])}
                    className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    disabled={savingBulkPromos}
                    onClick={() => void handlePublishBulkPromos()}
                    className="min-h-[40px] px-5 rounded-xl bg-[#EC4899] text-white text-xs sm:text-sm font-bold hover:bg-[#D4AF37] hover:text-[#0A0A0A] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {savingBulkPromos
                      ? 'Publishing...'
                      : `Publish All Promos (${bulkPromoDrafts.length})`}
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {bulkPromoDrafts.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-2xl border border-pink-100 bg-[#FFF1F2]/40 p-3.5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border border-[#D4AF37]/40 bg-[#0A0A0A] shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-2">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) =>
                            setBulkPromoDrafts((prev) =>
                              prev.map((d) =>
                                d.key === item.key ? { ...d, title: e.target.value } : d
                              )
                            )
                          }
                          placeholder="Promo title *"
                          className="w-full h-9 px-2.5 rounded-lg border border-pink-200 bg-white text-xs font-semibold focus:outline-none focus:border-[#EC4899]"
                        />
                        <input
                          type="text"
                          value={item.subtitle}
                          onChange={(e) =>
                            setBulkPromoDrafts((prev) =>
                              prev.map((d) =>
                                d.key === item.key ? { ...d, subtitle: e.target.value } : d
                              )
                            )
                          }
                          placeholder="Short subtitle"
                          className="w-full h-8 px-2.5 rounded-lg border border-pink-200 bg-white text-xs focus:outline-none focus:border-[#EC4899]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setBulkPromoDrafts((prev) => prev.filter((d) => d.key !== item.key))
                        }
                        aria-label="Remove promo draft"
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={item.buttonText}
                        onChange={(e) =>
                          setBulkPromoDrafts((prev) =>
                            prev.map((d) =>
                              d.key === item.key ? { ...d, buttonText: e.target.value } : d
                            )
                          )
                        }
                        placeholder="Button text"
                        className="h-8 px-2.5 rounded-lg border border-pink-200 bg-white text-xs"
                      />
                      <select
                        value={item.buttonLink}
                        onChange={(e) =>
                          setBulkPromoDrafts((prev) =>
                            prev.map((d) =>
                              d.key === item.key ? { ...d, buttonLink: e.target.value } : d
                            )
                          )
                        }
                        className="h-8 px-2 rounded-lg border border-pink-200 bg-white text-xs"
                      >
                        <option value="All">All Items</option>
                        <option value="/shop">Shop Page</option>
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

            {/* Saved Promos List */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-[#0A0A0A]">
                  Saved Promos ({promos.length})
                </h3>
                <span className="text-[11px] font-medium text-zinc-500">
                  Active promos auto-slide every 4s
                </span>
              </div>

              {promos.length === 0 ? (
                <div className="bg-white rounded-3xl border border-pink-100 p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#0A0A0A]">No custom promos saved yet</p>
                  <p className="text-xs text-zinc-500">
                    The homepage is currently showing the default &ldquo;FREE DELIVERY on Orders Above
                    ₦200,000&rdquo; banner. Create a promo on the left to customize it anytime.
                  </p>
                </div>
              ) : (
                promos.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-pink-100 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={p.imageUrl || DEFAULT_PROMO_IMAGE}
                        alt={p.title}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-xl object-cover border border-pink-100 shrink-0 bg-[#0A0A0A]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-bold ${
                              p.isActive ? 'text-emerald-700' : 'text-zinc-500'
                            }`}
                          >
                            {p.isActive ? 'ACTIVE ON' : 'PAUSED OFF'}
                          </span>
                          <span className="text-[11px] text-zinc-400 truncate">
                            Link: {p.buttonLink || 'All'}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#0A0A0A] line-clamp-1 mt-0.5">
                          {p.title}
                        </p>
                        {p.subtitle && (
                          <p className="text-xs text-zinc-500 line-clamp-2 mt-0.5">{p.subtitle}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-pink-50">
                      <button
                        type="button"
                        onClick={() => void togglePromoActive(p)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                          p.isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                            : 'bg-zinc-100 text-zinc-700 border border-zinc-200 hover:bg-zinc-200'
                        }`}
                      >
                        {p.isActive ? 'Turn OFF' : 'Turn ON'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPromoDraft({
                            ...p,
                            startsAt: p.startsAt || '',
                            endsAt: p.endsAt || '',
                          })
                        }
                        className="min-h-[34px] px-3 rounded-lg border border-pink-200 text-xs font-semibold text-[#0A0A0A] hover:border-[#EC4899] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      {confirmDeletePromoId === p.id ? (
                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => {
                              void deletePromo(p.id);
                              setConfirmDeletePromoId(null);
                              if (promoDraft.id === p.id) resetPromoDraft();
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePromoId(null)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePromoId(p.id)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 ml-auto inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. HERO BANNER MANAGER */}
      {tab === 'banners' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveBanner(bannerDraft);
          }}
          className="mt-6 max-w-2xl bg-white rounded-3xl border border-pink-100 p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-semibold text-zinc-900">Hero Banner &amp; Flash Timer</h2>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Headline</label>
            <input
              type="text"
              required
              value={bannerDraft.title}
              onChange={(e) => setBannerDraft({ ...bannerDraft, title: e.target.value })}
              className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Subtitle</label>
            <textarea
              rows={2}
              value={bannerDraft.subtitle}
              onChange={(e) => setBannerDraft({ ...bannerDraft, subtitle: e.target.value })}
              className="w-full p-3 rounded-xl border border-pink-200 text-sm"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">CTA Button Text</label>
              <input
                type="text"
                required
                value={bannerDraft.ctaText}
                onChange={(e) => setBannerDraft({ ...bannerDraft, ctaText: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Flash Sale End (ISO Date)
              </label>
              <input
                type="text"
                value={bannerDraft.flashSaleEndAt || ''}
                onChange={(e) => setBannerDraft({ ...bannerDraft, flashSaleEndAt: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Banner Image</label>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <img
                src={bannerDraft.image}
                alt="Hero preview"
                referrerPolicy="no-referrer"
                className="w-32 h-20 rounded-xl object-cover border border-pink-100"
              />
              <label
                htmlFor="admin-banner-upload"
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-rose-50 border border-pink-200 text-xs sm:text-sm font-semibold text-pink-700 hover:bg-pink-100 inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{uploadingImg ? 'Uploading...' : 'Upload New Image'}</span>
                <input
                  id="admin-banner-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleBannerImageUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
          >
            Save Hero Banner
          </button>
        </form>
      )}

      {/* 6. CUSTOMERS DIRECTORY */}
      {tab === 'customers' && (
        <div className="mt-4 sm:mt-6 space-y-3">
          {allCustomers.length === 0 ? (
            <div className="bg-white rounded-3xl border border-pink-100 p-10 text-center text-sm text-zinc-500">
              Signed-in verified customers will appear here.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {allCustomers.map((c) => (
                  <div key={c.uid} className="bg-white rounded-2xl border border-pink-100 p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm text-zinc-950 truncate">{c.displayName}</p>
                      <span className="text-[11px] font-semibold uppercase text-pink-600 shrink-0">
                        {c.role}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 truncate">{c.email}</p>
                    <p className="text-xs text-zinc-500">
                      {c.phone || 'No phone'} ·{' '}
                      {c.defaultCity ? `${c.defaultCity}, ${c.defaultState}` : c.defaultState || '—'}
                    </p>
                  </div>
                ))}
              </div>
              <div className="hidden md:block bg-white rounded-3xl border border-pink-100 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-rose-50/70 border-b border-pink-100 text-xs text-zinc-600">
                      <tr>
                        <th className="py-3.5 px-4 font-semibold">Name</th>
                        <th className="py-3.5 px-4 font-semibold">Email</th>
                        <th className="py-3.5 px-4 font-semibold">Phone</th>
                        <th className="py-3.5 px-4 font-semibold">Location</th>
                        <th className="py-3.5 px-4 font-semibold">Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-pink-50">
                      {allCustomers.map((c) => (
                        <tr key={c.uid}>
                          <td className="py-3 px-4 font-medium text-zinc-900">{c.displayName}</td>
                          <td className="py-3 px-4 text-zinc-600">{c.email}</td>
                          <td className="py-3 px-4 text-zinc-600">{c.phone || '—'}</td>
                          <td className="py-3 px-4 text-zinc-600">
                            {c.defaultCity ? `${c.defaultCity}, ${c.defaultState}` : c.defaultState || '—'}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-pink-600">{c.role}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* REVIEWS MODERATION */}
      {tab === 'reviews' && (() => {
        const publishedCount = reviews.filter((r) => r.status !== 'hidden').length;
        const hiddenCount = reviews.filter((r) => r.status === 'hidden').length;
        const verifiedCount = reviews.filter((r) => r.verifiedPurchase).length;
        const avgAllRating =
          reviews.length > 0
            ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
            : '0.0';

        const q = reviewSearch.trim().toLowerCase();
        const filteredReviews = reviews.filter((rev) => {
          const isHidden = rev.status === 'hidden';
          if (reviewStatusFilter === 'published' && isHidden) return false;
          if (reviewStatusFilter === 'hidden' && !isHidden) return false;
          if (reviewRatingFilter > 0 && Math.round(rev.rating) !== reviewRatingFilter) return false;
          if (!q) return true;
          const prod = products.find((p) => p.id === rev.productId);
          return (
            rev.userName.toLowerCase().includes(q) ||
            rev.comment.toLowerCase().includes(q) ||
            (prod?.name.toLowerCase().includes(q) ?? false)
          );
        });

        return (
          <div className="mt-4 sm:mt-6 space-y-5">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl bg-white border border-pink-100 p-4">
                <p className="text-xs font-medium text-zinc-500">Total Reviews</p>
                <p className="text-2xl font-bold text-zinc-950 mt-1 tabular-nums">{reviews.length}</p>
              </div>
              <div className="rounded-2xl bg-white border border-emerald-200 p-4">
                <p className="text-xs font-medium text-emerald-700">Published</p>
                <p className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">{publishedCount}</p>
              </div>
              <div className="rounded-2xl bg-white border border-amber-200 p-4">
                <p className="text-xs font-medium text-amber-700">Hidden</p>
                <p className="text-2xl font-bold text-amber-800 mt-1 tabular-nums">{hiddenCount}</p>
              </div>
              <div className="rounded-2xl bg-white border border-[#D4AF37]/40 p-4">
                <p className="text-xs font-medium text-[#9A7210]">Avg Rating · Verified</p>
                <p className="text-2xl font-bold text-zinc-950 mt-1 tabular-nums">
                  {avgAllRating}★ <span className="text-sm font-medium text-zinc-500">({verifiedCount})</span>
                </p>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="bg-white rounded-2xl border border-pink-100 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reviewSearch}
                    onChange={(e) => setReviewSearch(e.target.value)}
                    placeholder="Search by product, customer name, or comment..."
                    className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void fetchAllReviews()}
                  className="min-h-[42px] px-4 rounded-xl border border-[#D4AF37]/50 text-xs font-semibold text-zinc-900 hover:bg-rose-50 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#9A7210]" />
                  Refresh Reviews
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${reviews.length})` },
                      { id: 'published', label: `Published (${publishedCount})` },
                      { id: 'hidden', label: `Hidden (${hiddenCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReviewStatusFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        reviewStatusFilter === f.id
                          ? 'bg-[#0A0A0A] text-[#D4AF37]'
                          : 'bg-rose-50 text-zinc-700 hover:bg-pink-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[0, 5, 4, 3, 2, 1].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRatingFilter(star)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        reviewRatingFilter === star
                          ? 'bg-pink-500 text-white'
                          : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                      }`}
                    >
                      {star === 0 ? 'All Stars' : `${star}★`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Review Cards */}
            {filteredReviews.length === 0 ? (
              <div className="bg-white rounded-3xl border border-pink-100 p-10 text-center text-sm text-zinc-500">
                {reviews.length === 0
                  ? 'No customer reviews have been submitted yet.'
                  : 'No reviews match your current search or filters.'}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredReviews.map((rev) => {
                  const linkedProduct = products.find((p) => p.id === rev.productId);
                  const isHidden = rev.status === 'hidden';
                  const isBusy = moderatingReviewId === rev.id;
                  const isReplying = replyingReviewId === rev.id;
                  const isConfirmingDelete = confirmDeleteReviewId === rev.id;

                  return (
                    <div
                      key={rev.id}
                      className={`rounded-2xl border p-4 sm:p-5 bg-white transition-colors ${
                        isHidden ? 'border-amber-200 bg-amber-50/20' : 'border-pink-100'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {linkedProduct?.images[0] ? (
                            <img
                              src={linkedProduct.images[0]}
                              alt={linkedProduct.name}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-xl object-cover border border-pink-100 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-rose-50 border border-pink-100 flex items-center justify-center shrink-0">
                              <Package className="w-5 h-5 text-pink-400" />
                            </div>
                          )}

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {linkedProduct ? (
                                <button
                                  type="button"
                                  onClick={() => navigate('product', { productId: linkedProduct.id })}
                                  className="text-sm font-semibold text-zinc-950 hover:text-pink-600 text-left truncate cursor-pointer"
                                >
                                  {linkedProduct.name}
                                </button>
                              ) : (
                                <span className="text-sm font-semibold text-zinc-700">
                                  Product ({rev.productId})
                                </span>
                              )}
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                  isHidden
                                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {isHidden ? 'Hidden' : 'Published'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 mt-1">
                              <span className="font-semibold text-zinc-800">{rev.userName}</span>
                              {rev.verifiedPurchase && (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Verified Buyer
                                </span>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{formatDateTime(rev.createdAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-4 h-4 ${
                                s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-200'
                              }`}
                            />
                          ))}
                          <span className="ml-1 text-xs font-semibold text-zinc-700 tabular-nums">
                            {rev.rating}/5
                          </span>
                        </div>
                      </div>

                      <p className="mt-3 text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
                        {rev.comment}
                      </p>

                      {rev.adminReply && rev.adminReply.trim().length > 0 && !isReplying && (
                        <div className="mt-3 rounded-xl bg-rose-50/70 border border-pink-100 p-3 text-xs">
                          <p className="font-semibold text-[#9A7210]">Admin Response</p>
                          <p className="text-zinc-700 mt-1 leading-relaxed">{rev.adminReply}</p>
                        </div>
                      )}

                      {isReplying && (
                        <div className="mt-3 bg-rose-50/50 border border-pink-200 rounded-xl p-3 space-y-2.5">
                          <label className="block text-xs font-semibold text-zinc-800">
                            Store Response (visible under this review)
                          </label>
                          <textarea
                            value={replyDraftText}
                            onChange={(e) => setReplyDraftText(e.target.value)}
                            rows={2}
                            maxLength={500}
                            placeholder="Write a polite response to this customer..."
                            className="w-full rounded-xl border border-pink-200 bg-white p-2.5 text-xs sm:text-sm text-zinc-900 focus:outline-none focus:border-pink-500"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-zinc-400 tabular-nums">
                              {replyDraftText.length}/500
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              {rev.adminReply && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setModeratingReviewId(rev.id);
                                    try {
                                      await moderateReview(rev.id, { adminReply: '' });
                                      setReplyingReviewId(null);
                                      setReplyDraftText('');
                                    } finally {
                                      setModeratingReviewId(null);
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                                >
                                  Clear Reply
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingReviewId(null);
                                  setReplyDraftText('');
                                }}
                                className="px-3 py-1.5 rounded-lg border border-zinc-200 text-zinc-700 text-xs font-semibold hover:bg-zinc-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setModeratingReviewId(rev.id);
                                  try {
                                    await moderateReview(rev.id, { adminReply: replyDraftText });
                                    setReplyingReviewId(null);
                                    setReplyDraftText('');
                                  } finally {
                                    setModeratingReviewId(null);
                                  }
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-[#0A0A0A] text-[#D4AF37] text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? 'Saving...' : 'Save Reply'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="mt-4 pt-3 border-t border-pink-50 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setModeratingReviewId(rev.id);
                            try {
                              await moderateReview(rev.id, {
                                status: isHidden ? 'published' : 'hidden',
                              });
                            } finally {
                              setModeratingReviewId(null);
                            }
                          }}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                            isHidden
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {isHidden ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              Publish Review
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              Hide Review
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (isReplying) {
                              setReplyingReviewId(null);
                              setReplyDraftText('');
                            } else {
                              setReplyingReviewId(rev.id);
                              setReplyDraftText(rev.adminReply || '');
                            }
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-pink-200 text-xs font-semibold text-zinc-800 hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-pink-600" />
                          {rev.adminReply ? 'Edit Reply' : 'Reply'}
                        </button>

                        {!isConfirmingDelete ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReviewId(rev.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 ml-auto">
                            <span className="text-xs text-rose-700 font-medium">Confirm delete?</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setModeratingReviewId(rev.id);
                                try {
                                  await deleteReview(rev.id);
                                  setConfirmDeleteReviewId(null);
                                } finally {
                                  setModeratingReviewId(null);
                                }
                              }}
                              className="min-h-[36px] px-3 py-1 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                            >
                              Delete Permanently
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReviewId(null)}
                              className="min-h-[36px] px-3 py-1 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-semibold hover:bg-zinc-50 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* 7. STORE SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveSettings(settingsDraft);
          }}
          className="mt-4 sm:mt-6 max-w-2xl bg-white rounded-3xl border border-pink-100 p-4 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-semibold text-zinc-900">Store &amp; Delivery Settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Store Name</label>
              <input
                type="text"
                value={settingsDraft.storeName}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, storeName: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Contact Email</label>
              <input
                type="email"
                value={settingsDraft.contactEmail}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, contactEmail: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">WhatsApp Number</label>
              <input
                type="text"
                value={settingsDraft.whatsappNumber}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, whatsappNumber: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Free Delivery Threshold (₦)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={settingsDraft.freeDeliveryThreshold}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, freeDeliveryThreshold: Number(e.target.value) })
                }
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Lagos Delivery Fee (₦)</label>
              <input
                type="number"
                inputMode="numeric"
                value={settingsDraft.lagosDeliveryFee}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, lagosDeliveryFee: Number(e.target.value) })
                }
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Interstate Delivery Fee (₦)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={settingsDraft.interstateDeliveryFee}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, interstateDeliveryFee: Number(e.target.value) })
                }
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Bank Name</label>
              <input
                type="text"
                value={settingsDraft.bankName}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, bankName: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Account Name</label>
              <input
                type="text"
                value={settingsDraft.bankAccountName}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, bankAccountName: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Account Number</label>
              <input
                type="text"
                inputMode="numeric"
                value={settingsDraft.bankAccountNumber}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, bankAccountNumber: e.target.value })
                }
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Store Pickup Address</label>
            <input
              type="text"
              value={settingsDraft.pickupAddress}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, pickupAddress: e.target.value })}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm"
            />
          </div>

          <div className="pt-3 border-t border-pink-100 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900">Order Email Notifications</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Admin Email</label>
                <input
                  type="email"
                  value={settingsDraft.adminEmail ?? ADMIN_EMAIL}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, adminEmail: e.target.value })
                  }
                  placeholder={ADMIN_EMAIL}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm"
                />
              </div>
              <div className="rounded-xl bg-rose-50/70 border border-pink-100 px-3.5 py-2.5 text-xs text-zinc-600 leading-relaxed">
                Customer and Admin order emails are sent via the{' '}
                <strong className="text-zinc-900">send-order-email</strong> Supabase Edge Function using{' '}
                <span className="font-mono font-semibold text-zinc-800">RESEND_API_KEY</span> stored in Supabase Edge Function Secrets.
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
            >
              Save Store Settings
            </button>
          </div>
        </form>
      )}

      {/* PRODUCT ADD / EDIT MODAL (Full-screen mobile sheet + sticky bottom Save bar) */}
      {isAdmin && editingProduct && (
        <div
          className="fixed inset-0 z-[80] flex flex-col bg-white sm:bg-black/60 sm:backdrop-blur-sm sm:items-center sm:justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isNewProduct ? 'Add New Product' : 'Edit Product'}
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl bg-white sm:rounded-3xl sm:border sm:border-pink-100 sm:shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Sticky Top Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-pink-100 bg-white">
              <div className="min-w-0">
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-950 truncate">
                  {isNewProduct ? 'Add New Product' : 'Edit Product'}
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Publishes directly to store, categories &amp; carts
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isNewProduct && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProduct(null);
                      openBulkProductsModal();
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                  >
                    Add Multiple Products
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  aria-label="Close product form"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-rose-50 text-zinc-700 hover:bg-pink-100 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Form Fields (Single column on mobile, zero horizontal overflow) */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-5">
              {/* Product Photos Uploader FIRST or accessible? Keep fields clear + big tap targets */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="admin-prod-name" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Product Name *
                  </label>
                  <input
                    id="admin-prod-name"
                    type="text"
                    required
                    placeholder="e.g. Luxury Satin Blazer Set"
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
                  />
                </div>

                <div className="sm:col-span-2 rounded-2xl bg-[#FFF1F2]/60 border border-pink-100 p-3.5 sm:p-4 space-y-3">
                  {(() => {
                    const selectedCategories = editingProduct.categories || [];
                    const toggleCat = (cat: CategoryName) => {
                      const exists = selectedCategories.includes(cat);
                      if (exists) {
                        const next = selectedCategories.filter((c) => c !== cat);
                        setEditingProduct({
                          ...editingProduct,
                          categories: next,
                          category: next[0] || editingProduct.category,
                        });
                      } else {
                        if (selectedCategories.length >= 3) return;
                        const next = [...selectedCategories, cat];
                        setEditingProduct({
                          ...editingProduct,
                          categories: next,
                          category: next[0],
                        });
                      }
                    };
                    const removeCat = (cat: CategoryName) => {
                      const next = selectedCategories.filter((c) => c !== cat);
                      setEditingProduct({
                        ...editingProduct,
                        categories: next,
                        category: next[0] || editingProduct.category,
                      });
                    };

                    return (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-800">
                            Categories * (Select 1 to 3)
                          </span>
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              selectedCategories.length === 0
                                ? 'text-rose-600'
                                : selectedCategories.length >= 3
                                ? 'text-[#9A7210]'
                                : 'text-[#EC4899]'
                            }`}
                          >
                            {selectedCategories.length} of 3 selected
                          </span>
                        </div>

                        {/* Selected Category Chips above the list */}
                        {selectedCategories.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {selectedCategories.map((cat) => (
                              <span
                                key={cat}
                                className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/50 text-xs font-semibold"
                              >
                                <span>{cat}</span>
                                <button
                                  type="button"
                                  onClick={() => removeCat(cat)}
                                  aria-label={`Remove ${cat}`}
                                  className="w-4 h-4 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-rose-600 font-medium">
                            Please choose at least 1 category below.
                          </p>
                        )}

                        {/* Multi-Select Checkboxes */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {CATEGORIES.map((cat) => {
                            const checked = selectedCategories.includes(cat);
                            const atLimit = !checked && selectedCategories.length >= 3;
                            return (
                              <label
                                key={cat}
                                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2.5 transition-colors select-none ${
                                  checked
                                    ? 'bg-white border-[#EC4899] text-[#0A0A0A] ring-1 ring-[#EC4899]/30 cursor-pointer'
                                    : atLimit
                                    ? 'bg-zinc-50 border-zinc-200 text-zinc-400 opacity-60 cursor-not-allowed'
                                    : 'bg-white border-pink-200 text-zinc-700 hover:border-[#D4AF37] cursor-pointer'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={atLimit}
                                  onChange={() => toggleCat(cat)}
                                  className="w-4 h-4 rounded border-pink-300 text-[#EC4899] accent-[#EC4899] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <span className="leading-snug">{cat}</span>
                              </label>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div>
                  <label htmlFor="admin-prod-price" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Price (₦) *
                  </label>
                  <input
                    id="admin-prod-price"
                    type="number"
                    inputMode="numeric"
                    required
                    min={0}
                    placeholder="25000"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm tabular-nums bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
                  />
                </div>

                <div>
                  <label htmlFor="admin-prod-old-price" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Old Price (₦)
                  </label>
                  <input
                    id="admin-prod-old-price"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="32000"
                    value={oldPriceInput}
                    onChange={(e) => setOldPriceInput(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm tabular-nums bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
                  />
                </div>

                <div>
                  <label htmlFor="admin-prod-stock" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    {colorVariantsDraft.length > 0 ? 'Total Stock (Auto-summed from colors)' : 'Stock Quantity *'}
                  </label>
                  {colorVariantsDraft.length > 0 ? (
                    <div className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4AF37]/50 bg-[#FFF1F2]/70 flex items-center justify-between text-sm font-bold text-[#0A0A0A] tabular-nums">
                      <span>
                        {colorVariantsDraft.reduce((sum, v) => sum + getVariantTotalStock(v), 0)} units total
                      </span>
                      <span className="text-[11px] font-semibold text-[#9A7210]">
                        {colorVariantsDraft.length} colors
                      </span>
                    </div>
                  ) : (
                    <input
                      id="admin-prod-stock"
                      type="number"
                      inputMode="numeric"
                      required
                      min={0}
                      placeholder="15"
                      value={stockInput}
                      onChange={(e) => setStockInput(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm tabular-nums bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
                    />
                  )}
                </div>

                <div>
                  <label htmlFor="admin-prod-sizes" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Sizes (comma separated)
                  </label>
                  <input
                    id="admin-prod-sizes"
                    type="text"
                    value={sizesInput}
                    onChange={(e) => setSizesInput(e.target.value)}
                    placeholder="S, M, L, XL or 38, 39, 40"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
                  />
                </div>

                {colorVariantsDraft.length === 0 && (
                  <div>
                    <label htmlFor="admin-prod-colors" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Colors (comma separated, or use Color Stock below)
                    </label>
                    <input
                      id="admin-prod-colors"
                      type="text"
                      value={colorsInput}
                      onChange={(e) => setColorsInput(e.target.value)}
                      placeholder="Pink, Black, White"
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
                    />
                  </div>
                )}

                <div className="sm:col-span-2 rounded-2xl bg-[#FFF1F2]/50 border border-pink-100 p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="admin-prod-video" className="text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5">
                      <Film className="w-4 h-4 text-[#EC4899]" />
                      <span>Product Video (Optional)</span>
                    </label>
                    {editingProduct.videoUrl?.trim() && (
                      <button
                        type="button"
                        onClick={() => setEditingProduct({ ...editingProduct, videoUrl: '' })}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Video</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="admin-prod-video"
                      type="url"
                      value={editingProduct.videoUrl || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, videoUrl: e.target.value })}
                      placeholder="Paste YouTube, TikTok, Instagram, or MP4 link (https://...)"
                      className="w-full sm:flex-1 min-h-[46px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
                    />
                    <label
                      htmlFor="admin-prod-video-file"
                      className={`min-h-[46px] px-4 rounded-xl border-2 border-dashed border-[#D4AF37] bg-white hover:bg-[#FFF1F2] inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[#0A0A0A] cursor-pointer shrink-0 ${
                        uploadingVideo ? 'opacity-60 pointer-events-none' : ''
                      }`}
                    >
                      <Upload className="w-4 h-4 text-[#EC4899]" />
                      <span>
                        {uploadingVideo
                          ? `Uploading ${videoUploadProgress}%`
                          : 'Upload MP4 (Max 50MB)'}
                      </span>
                      <input
                        id="admin-prod-video-file"
                        type="file"
                        accept="video/mp4,video/*"
                        disabled={uploadingVideo}
                        onChange={(e) => void handleProductVideoUpload(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {uploadingVideo && (
                    <div className="w-full h-2 rounded-full bg-pink-100 overflow-hidden">
                      <div
                        className="h-full bg-[#EC4899] transition-all duration-200"
                        style={{ width: `${Math.max(8, videoUploadProgress)}%` }}
                      />
                    </div>
                  )}

                  {editingProduct.videoUrl?.trim() && (() => {
                    const parsed = parseProductVideo(editingProduct.videoUrl);
                    if (!parsed) return null;
                    if (parsed.kind === 'mp4') {
                      return (
                        <div className="rounded-xl overflow-hidden border border-pink-200 bg-black aspect-video max-h-48">
                          <video
                            src={parsed.src}
                            controls
                            muted
                            playsInline
                            className="w-full h-full object-contain"
                          />
                        </div>
                      );
                    }
                    return (
                      <div className="rounded-xl border border-pink-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-zinc-800 truncate">
                          <Play className="w-4 h-4 text-[#EC4899] shrink-0" />
                          <span className="capitalize">
                            {parsed.kind === 'external' ? parsed.platform : parsed.kind} video linked
                          </span>
                        </span>
                        <a
                          href={parsed.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#EC4899] font-semibold hover:underline shrink-0"
                        >
                          Open link
                        </a>
                      </div>
                    );
                  })()}

                  <p className="text-[11px] text-zinc-500">
                    Video plays first in the product gallery before photos. Supports YouTube, TikTok, Instagram Reels, or MP4 uploads up to 50MB.
                  </p>
                </div>
              </div>

              {/* COLOR VARIANTS WITH SEPARATE STOCK PER COLOR */}
              <div className="space-y-3 rounded-2xl bg-[#FFF1F2]/70 border-2 border-[#D4AF37]/40 p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-[#0A0A0A]">
                      Colors &amp; Separate Stock Per Color
                    </h3>
                    <p className="text-[11px] text-zinc-600">
                      Add unlimited colors with own stock, color swatch, optional price, and optional photo.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {colorVariantsDraft.length === 0 && colorsInput.trim() && (
                      <button
                        type="button"
                        onClick={importCommaColorsToVariants}
                        className="min-h-[38px] px-3 rounded-xl border border-pink-300 bg-white text-pink-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                      >
                        Split Listed Colors
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={addColorVariantRow}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#0A0A0A] text-[#D4AF37] text-xs font-bold hover:bg-[#EC4899] hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Color +</span>
                    </button>
                  </div>
                </div>

                {colorVariantsDraft.length === 0 ? (
                  <p className="text-xs text-zinc-500 bg-white/80 rounded-xl border border-pink-100 p-3">
                    No separate per-color stock added yet (using single Stock Quantity above). Tap{' '}
                    <strong>Add Color +</strong> to track stock per color (e.g. Red = 10, Blue = 5, Black = 3).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {colorVariantsDraft.map((variant, idx) => {
                      const variantTotal = getVariantTotalStock(variant);
                      const showSizes = Boolean(
                        expandedColorSizes[variant.id] ||
                          (variant.sizeStocks && variant.sizeStocks.length > 0)
                      );
                      return (
                        <div
                          key={variant.id}
                          className="rounded-2xl bg-white border border-pink-200 p-3.5 space-y-3 shadow-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-5 h-5 rounded-full border border-zinc-300 shrink-0"
                                style={{ backgroundColor: variant.hex || '#EC4899' }}
                              />
                              <span className="text-xs font-bold text-[#0A0A0A]">
                                Color {idx + 1}
                                {variant.name ? `: ${variant.name}` : ''}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  variantTotal <= 0
                                    ? 'bg-rose-100 text-rose-700'
                                    : variantTotal <= 2
                                    ? 'bg-orange-100 text-orange-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {variantTotal <= 0 ? 'OUT (0)' : `Stock: ${variantTotal}`}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setColorVariantsDraft((prev) => prev.filter((v) => v.id !== variant.id))
                              }
                              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold hover:bg-rose-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                            {/* Color Name */}
                            <div className="sm:col-span-4">
                              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                                Color Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={variant.name}
                                onChange={(e) =>
                                  updateColorVariantField(variant.id, { name: e.target.value })
                                }
                                placeholder="e.g. Red, Blue, Black"
                                className="w-full min-h-[42px] px-3 rounded-xl border border-pink-200 text-sm bg-white"
                              />
                            </div>

                            {/* Color Picker + Optional Swatch Upload */}
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                                Swatch Color / Icon
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="color"
                                  value={variant.hex || '#EC4899'}
                                  onChange={(e) =>
                                    updateColorVariantField(variant.id, { hex: e.target.value })
                                  }
                                  aria-label={`Color picker for ${variant.name || `Color ${idx + 1}`}`}
                                  className="w-11 h-[42px] p-1 rounded-xl border border-pink-200 bg-white cursor-pointer shrink-0"
                                />
                                {variant.swatchImage ? (
                                  <div className="relative w-10 h-[42px] rounded-xl overflow-hidden border border-pink-200 shrink-0">
                                    <img
                                      src={variant.swatchImage}
                                      alt={`${variant.name} swatch`}
                                      className="w-full h-full object-cover"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateColorVariantField(variant.id, { swatchImage: undefined })
                                      }
                                      aria-label="Remove swatch image"
                                      className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 hover:opacity-100 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <label className="flex-1 min-h-[42px] px-2 rounded-xl border border-dashed border-pink-200 bg-rose-50/40 text-[11px] font-semibold text-zinc-700 flex items-center justify-center cursor-pointer hover:bg-rose-50">
                                    <span>
                                      {uploadingColorId === `${variant.id}_swatchImage`
                                        ? '...'
                                        : 'Swatch'}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) =>
                                        void handleColorPhotoUpload(variant.id, 'swatchImage', e)
                                      }
                                      className="sr-only"
                                    />
                                  </label>
                                )}
                              </div>
                            </div>

                            {/* Stock for this color */}
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                                Stock *
                              </label>
                              {showSizes ? (
                                <div className="w-full min-h-[42px] px-2.5 rounded-xl border border-pink-200 bg-rose-50/60 flex items-center justify-center text-xs font-bold text-[#0A0A0A] tabular-nums">
                                  Total {variantTotal}
                                </div>
                              ) : (
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  required
                                  value={variant.stock}
                                  onChange={(e) =>
                                    updateColorVariantField(variant.id, {
                                      stock: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="w-full min-h-[42px] px-3 rounded-xl border border-pink-200 text-sm font-semibold tabular-nums bg-white"
                                />
                              )}
                            </div>

                            {/* Optional Custom Price for this color */}
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                                Color Price (₦, opt.)
                              </label>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                value={variant.extraPrice || ''}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  updateColorVariantField(variant.id, {
                                    extraPrice:
                                      e.target.value.trim() === '' || Number.isNaN(val) || val <= 0
                                        ? undefined
                                        : val,
                                  });
                                }}
                                placeholder="Main price"
                                className="w-full min-h-[42px] px-3 rounded-xl border border-pink-200 text-sm tabular-nums bg-white"
                              />
                            </div>
                          </div>

                          {/* Color Photo + Optional Sizes Per Color */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-pink-50">
                            <div className="flex items-center gap-2">
                              {variant.image ? (
                                <div className="flex items-center gap-2 bg-rose-50/60 border border-pink-200 rounded-xl p-1 pr-2">
                                  <img
                                    src={variant.image}
                                    alt={`${variant.name} preview`}
                                    referrerPolicy="no-referrer"
                                    className="w-9 h-9 rounded-lg object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateColorVariantField(variant.id, { image: undefined })
                                    }
                                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Remove Photo
                                  </button>
                                </div>
                              ) : (
                                <label className="min-h-[36px] px-3 rounded-xl border border-pink-200 bg-rose-50/60 hover:bg-rose-100 text-xs font-semibold text-pink-700 inline-flex items-center gap-1.5 cursor-pointer">
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>
                                    {uploadingColorId === `${variant.id}_image`
                                      ? 'Uploading...'
                                      : 'Color Photo (Optional)'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={Boolean(uploadingColorId)}
                                    onChange={(e) =>
                                      void handleColorPhotoUpload(variant.id, 'image', e)
                                    }
                                    className="sr-only"
                                  />
                                </label>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleColorSizes(variant)}
                              className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                                showSizes
                                  ? 'bg-[#0A0A0A] border-[#D4AF37] text-[#D4AF37]'
                                  : 'bg-white border-zinc-200 text-zinc-700 hover:border-pink-300'
                              }`}
                            >
                              {showSizes ? 'Use Single Color Stock' : '+ Track Sizes in Color'}
                            </button>
                          </div>

                          {/* Optional Sizes inside this color */}
                          {showSizes && (
                            <div className="rounded-xl bg-rose-50/50 border border-pink-100 p-3 space-y-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-zinc-800">
                                  Sizes for {variant.name || 'this color'}
                                </span>
                                <span className="font-bold text-[#9A7210] tabular-nums">
                                  Total {variant.name || 'Color'}: {variantTotal}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {(variant.sizeStocks || []).map((entry, sIdx) => (
                                  <div
                                    key={`${variant.id}-sz-${sIdx}`}
                                    className="flex items-center gap-1 bg-white rounded-lg border border-pink-200 p-1.5"
                                  >
                                    <input
                                      type="text"
                                      value={entry.size}
                                      onChange={(e) => {
                                        const nextSizes = [...(variant.sizeStocks || [])];
                                        nextSizes[sIdx] = { ...entry, size: e.target.value };
                                        updateColorVariantField(variant.id, {
                                          sizeStocks: nextSizes,
                                          stock: nextSizes.reduce((sum, s) => sum + s.stock, 0),
                                        });
                                      }}
                                      placeholder="Size"
                                      className="w-14 px-1.5 py-1 text-xs font-semibold border border-zinc-200 rounded bg-white"
                                    />
                                    <input
                                      type="number"
                                      inputMode="numeric"
                                      min={0}
                                      value={entry.stock}
                                      onChange={(e) => {
                                        const qty = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                        const nextSizes = [...(variant.sizeStocks || [])];
                                        nextSizes[sIdx] = { ...entry, stock: qty };
                                        updateColorVariantField(variant.id, {
                                          sizeStocks: nextSizes,
                                          stock: nextSizes.reduce((sum, s) => sum + s.stock, 0),
                                        });
                                      }}
                                      className="flex-1 min-w-0 px-1.5 py-1 text-xs font-bold tabular-nums border border-zinc-200 rounded bg-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextSizes = (variant.sizeStocks || []).filter(
                                          (_, i) => i !== sIdx
                                        );
                                        updateColorVariantField(variant.id, {
                                          sizeStocks: nextSizes,
                                          stock: nextSizes.reduce((sum, s) => sum + s.stock, 0),
                                        });
                                      }}
                                      aria-label="Remove size"
                                      className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextSizes = [
                                    ...(variant.sizeStocks || []),
                                    { size: 'New', stock: 0 },
                                  ];
                                  updateColorVariantField(variant.id, {
                                    sizeStocks: nextSizes,
                                    stock: nextSizes.reduce((sum, s) => sum + s.stock, 0),
                                  });
                                }}
                                className="text-xs font-semibold text-pink-700 hover:underline cursor-pointer"
                              >
                                + Add another size
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="admin-prod-desc" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Description *
                </label>
                <textarea
                  id="admin-prod-desc"
                  rows={3}
                  required
                  placeholder="Describe material, size fit, key features..."
                  value={editingProduct.description}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full p-3.5 rounded-xl border border-pink-200 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
                />
              </div>

              {/* Product Photos (Gallery, Camera, or URL) - Native mobile-first controls */}
              <div className="space-y-3 rounded-2xl bg-[#FFF1F2]/60 border border-pink-100 p-3.5 sm:p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-800">
                    Product Photos (Gallery, Camera, or URL)
                  </span>
                  <span className="text-xs font-semibold text-[#9A7210] tabular-nums">
                    {editingProduct.images.length}/8 photos
                  </span>
                </div>

                {/* Big Tappable Gallery & Camera Buttons (no display:none inputs!) */}
                <div className="grid grid-cols-2 gap-3">
                  <label
                    htmlFor="mobile-gallery-input"
                    className={`min-h-[56px] px-3 rounded-2xl border-2 border-dashed border-pink-300 bg-white active:bg-rose-50 flex items-center justify-center gap-2 text-pink-700 text-sm font-semibold cursor-pointer touch-manipulation ${
                      uploadingImg ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    <Upload className="w-5 h-5 shrink-0" />
                    <span>{uploadingImg ? 'Processing...' : 'Gallery'}</span>
                    <input
                      id="mobile-gallery-input"
                      ref={galleryInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingImg}
                      onChange={handleProductFileUpload}
                      className="sr-only"
                    />
                  </label>

                  <label
                    htmlFor="mobile-camera-input"
                    className={`min-h-[56px] px-3 rounded-2xl border-2 border-dashed border-[#D4AF37] bg-white active:bg-[#FFF1F2] flex items-center justify-center gap-2 text-[#9A7210] text-sm font-semibold cursor-pointer touch-manipulation ${
                      uploadingImg ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    <Camera className="w-5 h-5 shrink-0" />
                    <span>{uploadingImg ? 'Wait...' : 'Camera'}</span>
                    <input
                      id="mobile-camera-input"
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={uploadingImg}
                      onChange={handleProductFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                {/* Preview Thumbnails with Tap Reorder + Delete */}
                {editingProduct.images.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {editingProduct.images.map((url, idx) => (
                      <div
                        key={`${idx}-${url.slice(0, 24)}`}
                        className="rounded-xl overflow-hidden border border-pink-200 bg-white flex flex-col"
                      >
                        <div className="relative aspect-square w-full bg-rose-50">
                          <img
                            src={url}
                            alt={`Product photo ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          {idx === 0 && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#0A0A0A]/80 text-[#D4AF37] text-[9px] font-bold uppercase">
                              Cover
                            </span>
                          )}
                        </div>
                        <div className="flex items-center border-t border-pink-100 divide-x divide-pink-100 bg-white">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveProductImage(idx, -1)}
                            aria-label="Move photo left"
                            className="flex-1 min-h-[34px] flex items-center justify-center text-zinc-600 disabled:opacity-30 active:bg-rose-50 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === editingProduct.images.length - 1}
                            onClick={() => moveProductImage(idx, 1)}
                            aria-label="Move photo right"
                            className="flex-1 min-h-[34px] flex items-center justify-center text-zinc-600 disabled:opacity-30 active:bg-rose-50 cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProduct({
                                ...editingProduct,
                                images: editingProduct.images.filter((_, i) => i !== idx),
                              })
                            }
                            aria-label="Delete photo"
                            className="min-h-[34px] w-9 flex items-center justify-center text-rose-600 bg-rose-50/70 active:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Paste Image URL */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="Or paste image URL (https://...)"
                    className="w-full sm:flex-1 min-h-[46px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newImageUrl.trim()) return;
                      if (editingProduct.images.length >= 8) {
                        showToast('Maximum of 8 photos reached', 'info');
                        return;
                      }
                      setEditingProduct({
                        ...editingProduct,
                        images: [...editingProduct.images, newImageUrl.trim()].slice(0, 8),
                      });
                      setNewImageUrl('');
                    }}
                    className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-white border border-pink-300 text-pink-700 text-xs sm:text-sm font-semibold active:bg-pink-50 cursor-pointer shrink-0"
                  >
                    Add URL
                  </button>
                </div>

                <p className="text-[11px] text-zinc-500">
                  Photos are compressed automatically for fast mobile upload. Tap ← / → to set the Cover photo.
                </p>
              </div>

              {/* Collection Flags */}
              <div className="space-y-2 pb-2">
                <p className="text-xs font-semibold text-zinc-700">Display Options</p>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 text-xs font-medium text-zinc-800">
                  {(
                    [
                      ['isVisible', 'Visible on Store'],
                      ['isFlashSale', 'Flash Sale'],
                      ['isTrending', 'Trending'],
                      ['isBestSeller', 'Best Seller'],
                      ['isNewArrival', 'New Arrival'],
                    ] as const
                  ).map(([field, label]) => (
                    <label
                      key={field}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-pink-200 bg-white inline-flex items-center gap-2 cursor-pointer touch-manipulation"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(editingProduct[field])}
                        onChange={(e) =>
                          setEditingProduct({ ...editingProduct, [field]: e.target.checked })
                        }
                        className="accent-pink-500 w-4 h-4 shrink-0"
                      />
                      <span className="truncate">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* STICKY Bottom Save / Publish / Delete Bar — always visible even with mobile keyboard open */}
            <div className="shrink-0 sticky bottom-0 z-20 bg-white border-t border-pink-100 px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-wrap items-center gap-2.5 shadow-[0_-6px_20px_rgba(0,0,0,0.06)]">
              {!isNewProduct && (
                confirmModalDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteProduct(editingProduct.id);
                        setConfirmModalDelete(false);
                        setEditingProduct(null);
                      }}
                      className="min-h-[48px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmModalDelete(false)}
                      className="min-h-[48px] px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmModalDelete(true)}
                    className="min-h-[48px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs sm:text-sm font-semibold hover:bg-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>Delete</span>
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => {
                  setConfirmModalDelete(false);
                  setEditingProduct(null);
                }}
                className="min-h-[48px] px-4 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-700 active:bg-zinc-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct || uploadingImg || uploadingVideo || Boolean(uploadingColorId)}
                className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#EC4899] text-white text-base font-bold hover:bg-[#D4AF37] hover:text-[#0A0A0A] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  {savingProduct
                    ? 'Saving...'
                    : uploadingVideo
                    ? `Uploading Video (${videoUploadProgress}%)...`
                    : uploadingImg || uploadingColorId
                    ? 'Processing Photo...'
                    : isNewProduct
                    ? 'Save & Publish Product'
                    : 'Save Changes'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CATEGORY EDIT MODAL */}
      {editingCat && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveCategory(editingCat);
              setEditingCat(null);
            }}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 border border-pink-100"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">Edit {editingCat.name}</h3>
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                aria-label="Close category modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
              <textarea
                rows={3}
                value={editingCat.description}
                onChange={(e) => setEditingCat({ ...editingCat, description: e.target.value })}
                className="w-full p-3 rounded-xl border border-pink-200 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Image Path / URL</label>
              <input
                type="text"
                value={editingCat.image}
                onChange={(e) => setEditingCat({ ...editingCat, image: e.target.value })}
                className="w-full min-h-[48px] px-3 rounded-xl border border-pink-200 text-base sm:text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[48px] py-3 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
            >
              Save Category
            </button>
          </form>
        </div>
      )}

      {/* ORDER INSPECTION MODAL */}
      {liveInspectOrder && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-xl w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 space-y-4 border border-[#D4AF37]/30">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-semibold">{liveInspectOrder.orderNumber}</h3>
                <p className="text-xs text-zinc-500">{formatDateTime(liveInspectOrder.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInspectOrder(null);
                  setRejectingOrderId(null);
                  setRejectionReasonInput('');
                }}
                aria-label="Close order details"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FFF1F2] border border-[#D4AF37]/25 p-4 text-xs space-y-1.5">
              <p><strong>Customer:</strong> {liveInspectOrder.customerName} ({liveInspectOrder.customerPhone})</p>
              <p><strong>Email:</strong> {liveInspectOrder.customerEmail}</p>
              <p>
                <strong>Delivery:</strong> {liveInspectOrder.deliveryMethod} — {liveInspectOrder.address}
                {liveInspectOrder.city ? `, ${liveInspectOrder.city}` : ''}
                {liveInspectOrder.state ? `, ${liveInspectOrder.state}` : ''}
              </p>
              {liveInspectOrder.recipientIsMe === false && liveInspectOrder.recipientName && (
                <p>
                  <strong>Recipient:</strong> {liveInspectOrder.recipientName}
                  {liveInspectOrder.recipientPhone ? ` (${liveInspectOrder.recipientPhone})` : ''}
                </p>
              )}
              {liveInspectOrder.orderNote && (
                <p className="text-zinc-800">
                  <strong>Order Note:</strong> {liveInspectOrder.orderNote}
                </p>
              )}
              <p>
                <strong>Payment:</strong> {liveInspectOrder.paymentMethod} ({liveInspectOrder.paymentStatus})
              </p>
              {liveInspectOrder.paidAt && (
                <p>
                  <strong>Verified / Paid Date:</strong> {formatDateTime(liveInspectOrder.paidAt)}
                </p>
              )}
              {liveInspectOrder.paymentStatus === 'Payment Rejected' &&
                liveInspectOrder.paymentRejectionReason && (
                  <p className="text-rose-700 font-semibold">
                    <strong>Rejection Reason:</strong> {liveInspectOrder.paymentRejectionReason}
                  </p>
                )}
            </div>

            {/* Uploaded Payment Receipt Preview (BIG box + View Full Screen / Download / Open in New Tab) */}
            <div className="rounded-2xl border-2 border-[#D4AF37]/40 bg-rose-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#9A7210]">
                  Customer Payment Receipt
                </span>
                {liveInspectOrder.receiptImage && (
                  <span className="text-[11px] font-semibold text-zinc-500">
                    {liveInspectOrder.receiptImage.startsWith('data:application/pdf')
                      ? 'PDF Document'
                      : 'Image Screenshot / Photo'}
                  </span>
                )}
              </div>

              {!liveInspectOrder.receiptImage ? (
                <p className="text-xs text-zinc-500">No receipt image attached to this order.</p>
              ) : (
                <>
                  {liveInspectOrder.receiptImage.startsWith('data:application/pdf') ? (
                    <div className="rounded-2xl bg-white border border-pink-200 p-6 flex flex-col items-center justify-center text-center gap-2 min-h-[200px]">
                      <FileText className="w-12 h-12 text-[#EC4899]" />
                      <p className="text-sm font-bold text-zinc-900">PDF Payment Receipt Uploaded</p>
                      <p className="text-xs text-zinc-500 max-w-xs">
                        Use View Full Screen, Download Receipt, or Open in New Tab below to inspect the PDF.
                      </p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        openReceiptFullscreen(
                          liveInspectOrder.receiptImage!,
                          liveInspectOrder.orderNumber
                        )
                      }
                      className="block w-full rounded-2xl overflow-hidden border border-pink-200 bg-white hover:border-[#D4AF37] transition-colors cursor-zoom-in p-2"
                    >
                      <img
                        src={liveInspectOrder.receiptImage}
                        alt={`Payment receipt for ${liveInspectOrder.orderNumber}`}
                        className="w-full min-h-[240px] max-h-[420px] object-contain bg-zinc-50 rounded-xl mx-auto"
                      />
                    </button>
                  )}

                  {/* 3 Required Working Receipt Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        openReceiptFullscreen(
                          liveInspectOrder.receiptImage!,
                          liveInspectOrder.orderNumber
                        )
                      }
                      className="min-h-[44px] px-3 rounded-xl bg-[#0A0A0A] text-[#D4AF37] text-xs font-bold hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ZoomIn className="w-4 h-4 shrink-0" />
                      <span>View Full Screen</span>
                    </button>
                    <a
                      href={liveInspectOrder.receiptImage}
                      download={getReceiptDownloadFilename(
                        liveInspectOrder.orderNumber,
                        liveInspectOrder.receiptImage
                      )}
                      className="min-h-[44px] px-3 rounded-xl bg-[#EC4899] text-white text-xs font-bold hover:bg-pink-600 inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Download Receipt</span>
                    </a>
                    <a
                      href={inspectReceiptNewTabUrl || liveInspectOrder.receiptImage}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-3 rounded-xl bg-white border border-pink-200 text-zinc-900 text-xs font-bold hover:bg-rose-50 inline-flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0 text-[#9A7210]" />
                      <span>Open in New Tab</span>
                    </a>
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Delivery Status{' '}
                  {!isPaidOrder(liveInspectOrder) && liveInspectOrder.paymentMethod !== 'Paystack' && (
                    <span className="text-amber-700">(Verify payment or use Verify &amp; Confirm)</span>
                  )}
                </label>
                <select
                  value={liveInspectOrder.status}
                  onChange={(e) =>
                    void updateOrderStatus(liveInspectOrder.id, e.target.value as OrderStatus)
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-pink-200 text-xs font-semibold bg-white text-pink-700"
                >
                  {(
                    [
                      'Ordered',
                      'Processing',
                      'Shipped',
                      'Out for Delivery',
                      'Ready for Pickup',
                      'Picked Up',
                      'Delivered',
                      'Cancelled',
                    ] as OrderStatus[]
                  ).map((st) => {
                    const locked =
                      !isPaidOrder(liveInspectOrder) &&
                      liveInspectOrder.paymentMethod !== 'Paystack' &&
                      st !== 'Ordered' &&
                      st !== 'Cancelled';
                    return (
                      <option key={st} value={st} disabled={locked}>
                        {locked ? `${st} (Verify payment first)` : st}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Payment Status
                </label>
                <select
                  value={liveInspectOrder.paymentStatus}
                  onChange={(e) =>
                    void updateOrderStatus(
                      liveInspectOrder.id,
                      liveInspectOrder.status,
                      e.target.value as PaymentStatus
                    )
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-pink-200 text-xs font-medium bg-white"
                >
                  <option value="Awaiting Verification">Awaiting Verification</option>
                  <option value="Paid - Bank Transfer">Paid - Bank Transfer</option>
                  <option value="Payment Rejected">Payment Rejected</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {liveInspectOrder.items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-3 text-xs">
                  <img
                    src={item.image || BRAND_LOGO_URL}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = BRAND_LOGO_URL;
                    }}
                    className="w-10 h-10 rounded-lg object-cover bg-rose-50 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-zinc-900 truncate">{item.name}</p>
                    <p className="text-zinc-500">
                      Size: {item.size} · <strong className="text-zinc-800">Color: {item.color}</strong> · Qty: {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold text-[#9A7210] tabular-nums shrink-0">
                    {formatNaira(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#D4AF37]/30 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span>{formatNaira(liveInspectOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Delivery Fee</span>
                <span>{formatNaira(liveInspectOrder.deliveryFee)}</span>
              </div>
              {Boolean(liveInspectOrder.waybillFee) && (
                <div className="flex justify-between text-zinc-600">
                  <span>Waybill / Dispatch Fee</span>
                  <span>{formatNaira(liveInspectOrder.waybillFee || 0)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm pt-1">
                <span>Total Paid</span>
                <span className="text-[#9A7210]">{formatNaira(liveInspectOrder.total)}</span>
              </div>
            </div>

            {/* Verify / Reject Bank Transfer Controls (ONLY Admin; Verify hidden once paid) */}
            {rejectingOrderId === liveInspectOrder.id ? (
              <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 space-y-2.5">
                <label className="block text-xs font-semibold text-rose-900">
                  Reason for rejecting payment receipt
                </label>
                <input
                  type="text"
                  value={rejectionReasonInput}
                  onChange={(e) => setRejectionReasonInput(e.target.value)}
                  placeholder="e.g. Transfer not received yet or wrong amount"
                  className="w-full h-11 px-3 rounded-xl border border-rose-200 bg-white text-xs text-zinc-900 focus:outline-none focus:border-rose-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRejectingOrderId(null);
                      setRejectionReasonInput('');
                    }}
                    className="min-h-[42px] rounded-xl border border-zinc-300 bg-white text-xs font-semibold text-zinc-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmRejectReceipt(liveInspectOrder)}
                    className="min-h-[42px] rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                  >
                    Confirm Rejection
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {liveInspectOrder.status !== 'Cancelled' &&
                  (liveInspectOrder.paymentStatus !== 'Paid' ||
                    liveInspectOrder.status !== 'Delivered') && (
                    <button
                      type="button"
                      onClick={() => void verifyAndConfirmOrder(liveInspectOrder)}
                      className="w-full min-h-[48px] px-3 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Verify &amp; Confirm (Paid + Delivered)</span>
                    </button>
                  )}
                {isPendingOrder(liveInspectOrder) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void verifyBankTransferOrder(liveInspectOrder)}
                      className="w-full min-h-[46px] px-3 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs sm:text-sm font-bold hover:bg-emerald-100 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Verify Payment - Start Processing</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingOrderId(liveInspectOrder.id);
                        setRejectionReasonInput('');
                      }}
                      className="w-full min-h-[46px] px-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 text-xs sm:text-sm font-bold hover:bg-rose-100 cursor-pointer"
                    >
                      Reject Receipt
                    </button>
                  </div>
                ) : isPaidOrder(liveInspectOrder) ? (
                  <div className="space-y-2">
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Payment Verified ({liveInspectOrder.paymentStatus}) ·{' '}
                        {formatDateTime(liveInspectOrder.paidAt || liveInspectOrder.updatedAt)}
                      </span>
                    </div>
                    {liveInspectOrder.status === 'Processing' && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextStatus: OrderStatus =
                            liveInspectOrder.deliveryMethod === 'Pick up in store' ||
                            liveInspectOrder.deliveryMethod === 'Pickup'
                              ? 'Ready for Pickup'
                              : 'Shipped';
                          void updateOrderStatus(liveInspectOrder.id, nextStatus);
                        }}
                        className="w-full min-h-[46px] rounded-xl bg-[#EC4899] text-white text-xs sm:text-sm font-bold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
                      >
                        {liveInspectOrder.deliveryMethod === 'Pick up in store' ||
                        liveInspectOrder.deliveryMethod === 'Pickup'
                          ? 'Mark as Ready for Pickup'
                          : 'Mark as Shipped'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Payment Rejected — Processing remains locked.</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void sendOrderConfirmationEmail(liveInspectOrder, { copyAndOpenMail: true })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-pink-200 bg-rose-50/70 text-[#0A0A0A] text-xs font-semibold hover:bg-rose-100 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-[#EC4899]" />
                  <span>Resend Order Email</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInspectOrder(null);
                    setRejectingOrderId(null);
                    setRejectionReasonInput('');
                  }}
                  className="w-full min-h-[46px] rounded-xl bg-[#0A0A0A] text-white text-sm font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* FULLSCREEN RECEIPT ZOOM MODAL (Pinch-to-zoom + Zoom buttons + Download + X close) */}
      {zoomReceipt && (
        <div
          className="fixed inset-0 z-[95] bg-black/95 backdrop-blur-sm flex flex-col p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={`Receipt viewer for ${zoomReceipt.orderNumber}`}
          onClick={() => setZoomReceipt(null)}
        >
          <div
            className="w-full max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-white mb-3 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-mono text-xs sm:text-sm font-bold text-[#D4AF37]">
              Payment Receipt · {zoomReceipt.orderNumber}
            </p>
            <div className="flex items-center gap-2">
              {!zoomReceipt.isPdf && (
                <div className="inline-flex items-center rounded-full bg-white/10 border border-white/15 px-1.5 py-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setZoomLevel((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                    aria-label="Zoom out"
                    className="w-8 h-8 rounded-full hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono px-1.5 min-w-[44px] text-center">
                    {Math.round(zoomLevel * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomLevel((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                    aria-label="Zoom in"
                    className="w-8 h-8 rounded-full hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
              )}
              <a
                href={zoomReceipt.url}
                download={getReceiptDownloadFilename(zoomReceipt.orderNumber, zoomReceipt.url)}
                className="min-h-[40px] px-3.5 rounded-full bg-[#EC4899] hover:bg-pink-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => setZoomReceipt(null)}
                aria-label="Close fullscreen receipt"
                className="min-h-[40px] min-w-[40px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 min-h-0 w-full max-w-5xl mx-auto overflow-auto flex items-center justify-center touch-pinch-zoom"
            style={{ touchAction: 'manipulation pinch-zoom' }}
            onClick={(e) => e.stopPropagation()}
          >
            {zoomReceipt.isPdf ? (
              <object
                data={zoomReceipt.url}
                type="application/pdf"
                className="w-full h-full min-h-[75dvh] rounded-2xl bg-white"
              >
                <div className="bg-white text-zinc-900 rounded-2xl p-8 text-center space-y-4">
                  <FileText className="w-12 h-12 text-[#EC4899] mx-auto" />
                  <p className="text-sm font-semibold">PDF preview is unavailable in this browser.</p>
                  <a
                    href={zoomReceipt.url}
                    download={getReceiptDownloadFilename(zoomReceipt.orderNumber, zoomReceipt.url)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#EC4899] text-white text-xs font-bold"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download PDF Receipt</span>
                  </a>
                </div>
              </object>
            ) : (
              <img
                src={zoomReceipt.url}
                alt={`Full screen receipt for ${zoomReceipt.orderNumber}`}
                style={{
                  transform: `scale(${zoomLevel})`,
                  transformOrigin: 'center center',
                  touchAction: 'pinch-zoom',
                }}
                className="max-h-[82dvh] max-w-full rounded-2xl object-contain bg-white shadow-2xl transition-transform duration-150"
              />
            )}
          </div>
        </div>
      )}

      {/* QUICK STOCK UPDATE MODAL (Update per-color or per-size stock directly without full edit) */}
      {quickStockProduct && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Quick stock edit for ${quickStockProduct.name}`}
        >
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 border border-[#D4AF37]/40">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#EC4899]">
                  Quick Stock Manager
                </p>
                <h3 className="font-display text-lg sm:text-xl font-semibold text-[#0A0A0A] truncate">
                  {quickStockProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQuickStockProduct(null)}
                aria-label="Close quick stock modal"
                className="min-h-[40px] min-w-[40px] rounded-xl text-zinc-500 hover:bg-zinc-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {quickStockVariants.length > 0 ? (
              <div className="space-y-3">
                {quickStockVariants.map((variant, vIdx) => {
                  const currentQty = getVariantTotalStock(variant);
                  const hasSizes = Boolean(variant.sizeStocks && variant.sizeStocks.length > 0);
                  return (
                    <div
                      key={variant.id}
                      className="rounded-2xl border border-pink-200 bg-[#FFF1F2]/60 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-5 h-5 rounded-full border border-zinc-300 shrink-0"
                            style={{ backgroundColor: variant.hex || guessColorHex(variant.name) }}
                          />
                          <span className="text-sm font-bold text-[#0A0A0A]">{variant.name}</span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                            currentQty <= 0
                              ? 'bg-rose-600 text-white'
                              : currentQty <= 2
                              ? 'bg-orange-500 text-white'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {currentQty <= 0 ? 'OUT (0)' : `${currentQty} left`}
                        </span>
                      </div>

                      {hasSizes ? (
                        <div className="space-y-2 pt-1">
                          {variant.sizeStocks!.map((sz, sIdx) => (
                            <div
                              key={`${variant.id}-${sz.size}-${sIdx}`}
                              className="flex items-center justify-between gap-2 bg-white rounded-xl border border-pink-100 px-3 py-2"
                            >
                              <span className="text-xs font-bold text-zinc-800">Size {sz.size}</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuickStockVariants((prev) =>
                                      prev.map((v, i) => {
                                        if (i !== vIdx || !v.sizeStocks) return v;
                                        const nextSizes = v.sizeStocks.map((s, j) =>
                                          j === sIdx ? { ...s, stock: Math.max(0, s.stock - 1) } : s
                                        );
                                        return {
                                          ...v,
                                          sizeStocks: nextSizes,
                                          stock: nextSizes.reduce((acc, s) => acc + s.stock, 0),
                                        };
                                      })
                                    );
                                  }}
                                  className="w-8 h-8 rounded-lg border border-pink-200 text-xs font-bold hover:bg-rose-50 cursor-pointer"
                                >
                                  -1
                                </button>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  value={sz.stock}
                                  onChange={(e) => {
                                    const qty = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                    setQuickStockVariants((prev) =>
                                      prev.map((v, i) => {
                                        if (i !== vIdx || !v.sizeStocks) return v;
                                        const nextSizes = v.sizeStocks.map((s, j) =>
                                          j === sIdx ? { ...s, stock: qty } : s
                                        );
                                        return {
                                          ...v,
                                          sizeStocks: nextSizes,
                                          stock: nextSizes.reduce((acc, s) => acc + s.stock, 0),
                                        };
                                      })
                                    );
                                  }}
                                  className="w-14 h-8 text-center rounded-lg border border-pink-200 text-xs font-bold tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuickStockVariants((prev) =>
                                      prev.map((v, i) => {
                                        if (i !== vIdx || !v.sizeStocks) return v;
                                        const nextSizes = v.sizeStocks.map((s, j) =>
                                          j === sIdx ? { ...s, stock: s.stock + 1 } : s
                                        );
                                        return {
                                          ...v,
                                          sizeStocks: nextSizes,
                                          stock: nextSizes.reduce((acc, s) => acc + s.stock, 0),
                                        };
                                      })
                                    );
                                  }}
                                  className="w-8 h-8 rounded-lg border border-pink-200 text-xs font-bold hover:bg-rose-50 cursor-pointer"
                                >
                                  +1
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[-5, -1].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              onClick={() =>
                                setQuickStockVariants((prev) =>
                                  prev.map((v, i) =>
                                    i === vIdx
                                      ? { ...v, stock: Math.max(0, getVariantTotalStock(v) + delta) }
                                      : v
                                  )
                                )
                              }
                              className="h-10 px-3 rounded-xl bg-white border border-pink-200 text-xs font-bold text-zinc-700 hover:bg-rose-50 cursor-pointer"
                            >
                              {delta}
                            </button>
                          ))}
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={currentQty}
                            onChange={(e) => {
                              const qty = Math.max(0, Math.floor(Number(e.target.value) || 0));
                              setQuickStockVariants((prev) =>
                                prev.map((v, i) => (i === vIdx ? { ...v, stock: qty } : v))
                              );
                            }}
                            className="flex-1 min-w-[70px] h-10 text-center rounded-xl border border-pink-200 bg-white text-sm font-bold tabular-nums"
                          />
                          {[1, 5].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              onClick={() =>
                                setQuickStockVariants((prev) =>
                                  prev.map((v, i) =>
                                    i === vIdx
                                      ? { ...v, stock: Math.max(0, getVariantTotalStock(v) + delta) }
                                      : v
                                  )
                                )
                              }
                              className="h-10 px-3 rounded-xl bg-white border border-pink-200 text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            >
                              +{delta}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-pink-200 bg-[#FFF1F2]/60 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-zinc-700">
                  <span>Total Product Stock</span>
                  <span className="font-bold text-[#9A7210] tabular-nums">{quickStockTotal} left</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[-5, -1].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => setQuickStockTotal((prev) => Math.max(0, prev + delta))}
                      className="h-11 px-3.5 rounded-xl bg-white border border-pink-200 text-xs font-bold text-zinc-700 hover:bg-rose-50 cursor-pointer"
                    >
                      {delta}
                    </button>
                  ))}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={quickStockTotal}
                    onChange={(e) =>
                      setQuickStockTotal(Math.max(0, Math.floor(Number(e.target.value) || 0)))
                    }
                    className="flex-1 min-w-[80px] h-11 text-center rounded-xl border border-pink-200 bg-white text-sm font-bold tabular-nums"
                  />
                  {[1, 5].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => setQuickStockTotal((prev) => Math.max(0, prev + delta))}
                      className="h-11 px-3.5 rounded-xl bg-white border border-pink-200 text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                    >
                      +{delta}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-xs font-semibold text-zinc-600 pt-1">
              <span>New Combined Total Stock</span>
              <span className="text-sm font-bold text-[#0A0A0A] tabular-nums">
                {quickStockVariants.length > 0
                  ? quickStockVariants.reduce((sum, v) => sum + getVariantTotalStock(v), 0)
                  : quickStockTotal}{' '}
                units
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setQuickStockProduct(null)}
                className="min-h-[46px] rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingQuickStock}
                onClick={async () => {
                  setSavingQuickStock(true);
                  try {
                    const nextTotal =
                      quickStockVariants.length > 0
                        ? quickStockVariants.reduce((sum, v) => sum + getVariantTotalStock(v), 0)
                        : quickStockTotal;
                    await quickUpdateProductStock(quickStockProduct, quickStockVariants, nextTotal);
                    setQuickStockProduct(null);
                  } finally {
                    setSavingQuickStock(false);
                  }
                }}
                className="min-h-[46px] rounded-xl bg-[#EC4899] text-white text-xs sm:text-sm font-bold hover:bg-[#D4AF37] hover:text-[#0A0A0A] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {savingQuickStock ? 'Saving...' : 'Save Stock'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* BULK UPLOAD MODAL ("Add Multiple Products") */}
      {isAdmin && bulkProductsOpen && (
        <div
          className="fixed inset-0 z-[82] flex flex-col bg-white sm:bg-black/60 sm:backdrop-blur-sm sm:items-center sm:justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Multiple Products"
        >
          <div className="w-full h-[100dvh] sm:h-auto sm:max-h-[92dvh] sm:max-w-5xl bg-white sm:rounded-3xl sm:border sm:border-pink-100 sm:shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-pink-100 bg-white">
              <div className="min-w-0">
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0A0A0A] truncate">
                  Add Multiple Products ({bulkProductsDraft.length})
                </h2>
                <p className="text-xs text-zinc-500">
                  Select multiple photos at once, add cards manually, or upload a CSV file.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkProductsOpen(false)}
                aria-label="Close bulk upload"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-rose-50 text-zinc-700 hover:bg-pink-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Action & Quick Defaults Toolbar */}
            <div className="shrink-0 px-4 sm:px-6 py-3 bg-[#FFF1F2]/70 border-b border-pink-100 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <label
                  htmlFor="bulk-product-images-input"
                  className={`min-h-[42px] px-4 rounded-xl bg-[#EC4899] text-white text-xs sm:text-sm font-bold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2 cursor-pointer ${
                    uploadingBulkProductImgs ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadingBulkProductImgs ? 'Processing Photos...' : 'Select Multiple Photos'}
                  </span>
                  <input
                    id="bulk-product-images-input"
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingBulkProductImgs}
                    onChange={(e) => void handleBulkProductImagesSelect(e)}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    setBulkProductsDraft((prev) => [...prev, createEmptyBulkCard()])
                  }
                  className="min-h-[42px] px-3.5 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-[#0A0A0A] hover:border-[#EC4899] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#EC4899]" />
                  <span>+ Add Product Card</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setBulkProductsDraft((prev) => [
                      ...prev,
                      createEmptyBulkCard(),
                      createEmptyBulkCard(),
                      createEmptyBulkCard(),
                    ])
                  }
                  className="min-h-[42px] px-3.5 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-[#0A0A0A] hover:border-[#EC4899] cursor-pointer"
                >
                  + Add 3 Cards
                </button>

                <label
                  htmlFor="bulk-product-csv-input"
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-xs font-semibold hover:bg-zinc-900 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Upload CSV</span>
                  <input
                    id="bulk-product-csv-input"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => void handleBulkCsvUpload(e)}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="min-h-[42px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-600 hover:bg-zinc-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sample CSV</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Default Category
                  </label>
                  <select
                    value={bulkDefaultCategory}
                    onChange={(e) => setBulkDefaultCategory(e.target.value as CategoryName)}
                    className="w-full h-9 px-2.5 rounded-lg border border-pink-200 bg-white text-xs"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Default Price (₦)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={bulkDefaultPrice}
                    onChange={(e) => setBulkDefaultPrice(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-pink-200 bg-white text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Default Stock
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={bulkDefaultStock}
                    onChange={(e) => setBulkDefaultStock(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-pink-200 bg-white text-xs tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBulkProductsDraft((prev) =>
                      prev.map((card) => ({
                        ...card,
                        category: bulkDefaultCategory,
                        price: bulkDefaultPrice || card.price,
                        stock: bulkDefaultStock || card.stock,
                      }))
                    );
                    showToast('Applied defaults to all cards', 'info');
                  }}
                  className="h-9 px-3 rounded-lg bg-white border border-[#D4AF37] text-xs font-bold text-[#9A7210] hover:bg-[#FFF1F2] cursor-pointer"
                >
                  Apply to All Cards
                </button>
              </div>
            </div>

            {/* Scrollable Cards Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
              {bulkProductsDraft.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-pink-200 p-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#0A0A0A]">No product cards yet</p>
                  <p className="text-xs text-zinc-500">
                    Click &ldquo;Select Multiple Photos&rdquo;, &ldquo;+ Add Product Card&rdquo;, or &ldquo;Upload CSV&rdquo; above to get started.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {bulkProductsDraft.map((card, idx) => (
                    <div
                      key={card.key}
                      className="rounded-2xl border border-pink-100 bg-white p-4 space-y-3 shadow-xs"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-20 shrink-0 space-y-1.5">
                          <div className="w-20 h-20 rounded-xl overflow-hidden border border-pink-100 bg-rose-50 flex items-center justify-center">
                            {card.imageUrl ? (
                              <img
                                src={card.imageUrl}
                                alt={card.name || `Product ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ImageIcon className="w-6 h-6 text-pink-300" />
                            )}
                          </div>
                          <label className="block text-center text-[11px] font-semibold text-[#EC4899] hover:underline cursor-pointer">
                            <span>{card.imageUrl ? 'Change' : 'Add Photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleBulkSingleCardImageUpload(card.key, e)}
                              className="sr-only"
                            />
                          </label>
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9A7210]">
                              Item #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setBulkProductsDraft((prev) =>
                                  prev.filter((c) => c.key !== card.key)
                                )
                              }
                              aria-label="Remove product card"
                              className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <input
                            type="text"
                            value={card.name}
                            onChange={(e) =>
                              setBulkProductsDraft((prev) =>
                                prev.map((c) =>
                                  c.key === card.key ? { ...c, name: e.target.value } : c
                                )
                              )
                            }
                            placeholder="Product name *"
                            className="w-full h-9 px-3 rounded-lg border border-pink-200 text-xs font-semibold focus:outline-none focus:border-[#EC4899]"
                          />

                          <select
                            value={card.category}
                            onChange={(e) =>
                              setBulkProductsDraft((prev) =>
                                prev.map((c) =>
                                  c.key === card.key
                                    ? { ...c, category: e.target.value as CategoryName }
                                    : c
                                )
                              )
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-pink-200 text-xs bg-white"
                          >
                            {CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Price (₦) *
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={card.price}
                            onChange={(e) =>
                              setBulkProductsDraft((prev) =>
                                prev.map((c) =>
                                  c.key === card.key ? { ...c, price: e.target.value } : c
                                )
                              )
                            }
                            className="w-full h-8 px-2.5 rounded-lg border border-pink-200 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Old Price (₦)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={card.oldPrice}
                            placeholder="Optional"
                            onChange={(e) =>
                              setBulkProductsDraft((prev) =>
                                prev.map((c) =>
                                  c.key === card.key ? { ...c, oldPrice: e.target.value } : c
                                )
                              )
                            }
                            className="w-full h-8 px-2.5 rounded-lg border border-pink-200 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Stock *
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={card.stock}
                            onChange={(e) =>
                              setBulkProductsDraft((prev) =>
                                prev.map((c) =>
                                  c.key === card.key ? { ...c, stock: e.target.value } : c
                                )
                              )
                            }
                            className="w-full h-8 px-2.5 rounded-lg border border-pink-200 text-xs tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={card.sizes}
                          onChange={(e) =>
                            setBulkProductsDraft((prev) =>
                              prev.map((c) =>
                                c.key === card.key ? { ...c, sizes: e.target.value } : c
                              )
                            )
                          }
                          placeholder="Sizes (S, M, L)"
                          className="h-8 px-2.5 rounded-lg border border-pink-200 text-xs"
                        />
                        <input
                          type="text"
                          value={card.imageUrl.startsWith('data:') ? '' : card.imageUrl}
                          onChange={(e) =>
                            setBulkProductsDraft((prev) =>
                              prev.map((c) =>
                                c.key === card.key ? { ...c, imageUrl: e.target.value } : c
                              )
                            )
                          }
                          placeholder={
                            card.imageUrl.startsWith('data:')
                              ? 'Photo attached'
                              : 'Or paste image URL'
                          }
                          className="h-8 px-2.5 rounded-lg border border-pink-200 text-xs"
                        />
                      </div>

                      <textarea
                        rows={2}
                        value={card.description}
                        onChange={(e) =>
                          setBulkProductsDraft((prev) =>
                            prev.map((c) =>
                              c.key === card.key ? { ...c, description: e.target.value } : c
                            )
                          )
                        }
                        placeholder="Short description..."
                        className="w-full p-2 rounded-lg border border-pink-200 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-t border-pink-100 bg-white">
              <button
                type="button"
                onClick={() => setBulkProductsOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingBulkProducts || uploadingBulkProductImgs || bulkProductsDraft.length === 0}
                onClick={() => void handlePublishBulkProducts()}
                className="min-h-[46px] px-6 rounded-xl bg-[#EC4899] text-white text-xs sm:text-sm font-bold hover:bg-[#D4AF37] hover:text-[#0A0A0A] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {savingBulkProducts
                  ? 'Publishing Products...'
                  : `Publish ${bulkProductsDraft.filter((c) => c.name.trim()).length} Product(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
};
