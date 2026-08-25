import React, { useState, useEffect, useMemo } from 'react';
import { db, auth } from '../firebase';
import { GoogleGenAI } from "@google/genai";
import ReactMarkdown from 'react-markdown';
import { 
  collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, setDoc, 
  query, orderBy, serverTimestamp 
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { Product, Order, Settings, Category, Side, CustomerRecord, Holiday, BlockedCustomer, WaitlistEntry } from '../types';
import { 
  Settings as SettingsIcon, Package, History, LogOut, Plus, Trash2, Edit2, 
  Save, X, Copy, CheckCircle2, Loader2, Layers, Image as ImageIcon,
  ArrowUp, ArrowDown, MessageCircle, Calendar, Printer, Cake, Eye, EyeOff,
  DollarSign, Coins, ChevronDown, ChevronUp, Users, FlaskConical,
  Scissors, Palette, Sparkles, MapPin, Globe, Sparkles as SparklesAI,
  ArrowLeft, ChevronRight, Clock, Send, ShieldAlert, UserX, ListChecks,
  QrCode, PhoneOff, UserCheck, ExternalLink, Download, CalendarPlus
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatPhoneNumber } from '../lib/utils';
import { toast } from 'sonner';
import { DEFAULT_LOGO } from '../constants';
import { QRCodeSVG } from 'qrcode.react';
import DayCalendar from './DayCalendar';


const DeptLogin = ({ 
  dept, 
  settings, 
  password, 
  onPasswordChange, 
  onLogin 
}: { 
  dept: 'hair' | 'makeup' | 'nails';
  settings: Settings;
  password: string;
  onPasswordChange: (val: string) => void;
  onLogin: () => void;
}) => {
  const label = dept === 'hair' ? 'Cabelo' : dept === 'makeup' ? 'Maquiagem' : 'Unhas';
  
  const deptImages = {
    hair: settings.hairIcon || "https://i.ibb.co/C3yNR5zM/black-hair.png",
    makeup: settings.makeupIcon || "https://i.ibb.co/Qg2PjTC/make.png",
    nails: settings.nailsIcon || "https://i.ibb.co/Xx8KrB9k/unhas.png"
  };

  return (
    <div className="flex flex-col items-center justify-center py-20 px-4 space-y-8 animate-in fade-in zoom-in duration-500">
      <div className="w-52 h-52 rounded-full bg-white p-1 shadow-2xl overflow-hidden flex items-center justify-center border-4 border-white">
        <img src={deptImages[dept]} alt={label} className="w-full h-full object-cover rounded-full" referrerPolicy="no-referrer" />
      </div>
      <div className="text-center space-y-2">
        <h2 className="text-3xl font-serif font-bold italic" style={{ color: settings.primaryColor }}>Acesso: {label}</h2>
        <p className="text-sm opacity-60">Digite a senha do setor para continuar</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); onLogin(); }} className="w-full max-w-xs space-y-4">
        <input
          type="password"
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
          className="w-full p-4 rounded-2xl bg-white border-2 border-black/5 shadow-inner text-center font-bold tracking-widest outline-none focus:border-black/10 transition-all font-sans"
          placeholder="••••"
          autoFocus
        />
        <button 
          type="submit"
          className="w-full py-4 rounded-2xl text-white font-bold shadow-lg hover:opacity-90 transition-all active:scale-[0.98] font-sans"
          style={{ backgroundColor: settings.primaryColor }}
        >
          Entrar no Setor
        </button>
      </form>
    </div>
  );
};

export default function Admin({ settings, setSettings, setIsAdmin }: { 
  settings: Settings, 
  setSettings: React.Dispatch<React.SetStateAction<Settings>>,
  setIsAdmin: React.Dispatch<React.SetStateAction<boolean>>
}) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [password, setPassword] = useState('');
  const [deptPasswords, setDeptPasswords] = useState({
    hair: '',
    makeup: '',
    nails: ''
  });
  const [deptLoggedIn, setDeptLoggedIn] = useState({
    hair: true,
    makeup: true,
    nails: true
  });
  const [orderDeptToLogin, setOrderDeptToLogin] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'settings' | 'hair' | 'orders' | 'categories' | 'sides' | 'customers' | 'holidays' | 'seo' | 'blacklist' | 'waitlist'>('orders');
  const [sides, setSides] = useState<Side[]>([]);
  const [newSide, setNewSide] = useState<Partial<Side>>({ name: '', price: 0 });
  const [isEditingSide, setIsEditingSide] = useState<Side | null>(null);
  const [sidePriceInput, setSidePriceInput] = useState('');
  
  const [customerRecords, setCustomerRecords] = useState<CustomerRecord[]>([]);
  const [newFormula, setNewFormula] = useState('');
  const [formulaPhotos, setFormulaPhotos] = useState<string[]>([]);
  
  // Blacklist (Bloqueio de Números) State
  const [blockedCustomers, setBlockedCustomers] = useState<BlockedCustomer[]>([]);
  const [newBlockedPhone, setNewBlockedPhone] = useState('');
  const [newBlockedName, setNewBlockedName] = useState('');
  const [newBlockedEmail, setNewBlockedEmail] = useState('');
  const [newBlockedReason, setNewBlockedReason] = useState('');
  const [blockedSearch, setBlockedSearch] = useState('');

  // Waitlist (Lista de Espera) State
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [waitlistSearch, setWaitlistSearch] = useState('');
  const [waitlistStatusFilter, setWaitlistStatusFilter] = useState<'all' | 'pending' | 'contacted' | 'resolved'>('all');
  
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [isEditingProduct, setIsEditingProduct] = useState<Product | null>(null);
  const [newProduct, setNewProduct] = useState<Omit<Product, 'id'>>({
    title: '',
    description: '',
    price: 0,
    oldPrice: 0,
    priceType: 'fixed',
    duration: 0,
    gender: 'feminino',
    image: '',
    categoryId: '',
    isMeal: false,
    ingredients: '',
    allowedSides: [],
    isActive: true,
    requiresPhotoAnalysis: false
  });
  const [priceInput, setPriceInput] = useState('');
  const [durationHours, setDurationHours] = useState('0');
  const [durationMinutes, setDurationMinutes] = useState('0');

  const [isEditingCategory, setIsEditingCategory] = useState<Category | null>(null);
  const [newCategory, setNewCategory] = useState<{title: string, order: number, department?: 'hair' | 'makeup' | 'nails'}>({ title: '', order: 0 });

  const [copied, setCopied] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [customerDeptFilter, setCustomerDeptFilter] = useState<'all' | 'hair'>('all');
  const [orderDeptFilter, setOrderDeptFilter] = useState<'all' | 'hair'>('all');
  const [showBirthdaysOnly, setShowBirthdaysOnly] = useState(false);
  const [showBatchSummary, setShowBatchSummary] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('pending');
  const [isEditingOrder, setIsEditingOrder] = useState<Order | null>(null);
  const [isEditingCustomer, setIsEditingCustomer] = useState<any | null>(null);
  const [editCustomerForm, setEditCustomerForm] = useState<any>({});
  const [editOrderForm, setEditOrderForm] = useState<Partial<Order>>({});
  const [oldPriceInput, setOldPriceInput] = useState('');
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayEndDate, setNewHolidayEndDate] = useState('');
  const [newHolidayDepts, setNewHolidayDepts] = useState<('all' | 'hair')[]>(['all']);

  const [isOpeningGap, setIsOpeningGap] = useState<Order | null>(null);
  const [gapInput, setGapInput] = useState({ start: '', end: '' });

  const currentDepartment = activeTab === 'hair' ? 'hair' : undefined;
  const [expandedOrders, setExpandedOrders] = useState<string[]>([]);
  const [expandedCustomers, setExpandedCustomers] = useState<string[]>([]);
  const [isAttendingOrder, setIsAttendingOrder] = useState<Order | null>(null);
  const [isGeneratingSEO, setIsGeneratingSEO] = useState(false);
  const [reminderMode, setReminderMode] = useState<'today' | '48h' | null>(null);
  const [attendingStep, setAttendingStep] = useState(1);
  const [showGiftVoucher, setShowGiftVoucher] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  const mergedWaitlist = useMemo(() => {
    const list = [...waitlist];
    orders.forEach(o => {
      if ((o as any).isWaitlist) {
        if (!list.some(w => w.id === o.id)) {
          list.push({
            id: o.id,
            customerName: o.customerName,
            phone: o.phone,
            email: o.email || '',
            preferredDate: (o as any).preferredDate || o.appointmentDate || '',
            preferredShift: (o as any).preferredShift || o.appointmentTime || 'any',
            serviceName: (o as any).serviceName || (o.items && o.items.map(i => i.title).join(', ')) || 'Procedimento',
            notes: (o as any).notes || o.observation || '',
            status: (o as any).status || 'pending',
            createdAt: o.createdAt
          });
        }
      }
    });
    return list;
  }, [waitlist, orders]);

  const uniqueCustomers = useMemo(() => {
    const customerMap = new Map<string, {
      name: string;
      phone: string;
      instagram?: string;
      email: string;
      birthday: string;
      address: string;
      orderLanguage?: string;
      lastOrder: any;
      totalOrders: number;
      departments: Set<string>;
      isBlocked?: boolean;
    }>();

    orders.filter(o => !(o as any).isWaitlist).forEach(order => {
      const key = (order.phone || order.email || order.customerName).toLowerCase();
      const orderDepts = order.items?.map(i => i.department).filter(Boolean) || [];

      if (!customerMap.has(key)) {
        customerMap.set(key, {
          name: order.customerName,
          phone: order.phone,
          instagram: order.instagram,
          email: order.email,
          birthday: order.birthday,
          address: order.address,
          orderLanguage: order.orderLanguage,
          lastOrder: order.createdAt,
          totalOrders: 1,
          departments: new Set(orderDepts as string[]),
          isBlocked: false
        });
      } else {
        const existing = customerMap.get(key)!;
        existing.totalOrders += 1;
        orderDepts.forEach(d => existing.departments.add(d as string));
        if (order.createdAt?.toDate && existing.lastOrder?.toDate) {
          if (order.createdAt.toDate() > existing.lastOrder.toDate()) {
            existing.lastOrder = order.createdAt;
            existing.name = order.customerName;
            existing.instagram = order.instagram;
            existing.birthday = order.birthday;
            existing.address = order.address;
            existing.orderLanguage = order.orderLanguage;
          }
        }
      }
    });

    customerRecords.forEach(record => {
      const key = (record.phone || record.email || record.name).toLowerCase();
      if (customerMap.has(key)) {
        customerMap.get(key)!.isBlocked = record.isBlocked;
      } else {
        customerMap.set(key, {
          name: record.name,
          phone: record.phone,
          instagram: '',
          email: record.email || '',
          birthday: '',
          address: '',
          lastOrder: null,
          totalOrders: 0,
          departments: new Set(),
          isBlocked: record.isBlocked
        });
      }
    });

    return Array.from(customerMap.values());
  }, [orders, customerRecords]);

  const slugify = (text: string) => {
    return text
      .toString()
      .toLowerCase()
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '-')
      .replace(/[^\w-]+/g, '')
      .replace(/--+/g, '-');
  };

  const getMaxAppointmentDate = () => {
    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    const currentDay = today.getDate();

    let targetMonth = currentMonth;
    let targetYear = currentYear;

    if (currentDay >= 20) {
      targetMonth += 1;
      if (targetMonth > 11) {
        targetMonth = 0;
        targetYear += 1;
      }
    }

    const lastDay = new Date(targetYear, targetMonth + 1, 0);
    return lastDay.toISOString().split('T')[0];
  };

  const handleBrandNameChange = (name: string) => {
    setSettings(prev => ({
      ...prev,
      brandName: name,
      slug: slugify(name)
    }));
  };

  const handleWhatsappChange = (value: string) => {
    const countryCode = settings.whatsappCountryCode || '+1';
    const formatted = formatPhoneNumber(value, countryCode);
    setSettings(prev => ({ ...prev, whatsappNumber: formatted }));
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    setLoading(true);

    const unsubProducts = onSnapshot(query(collection(db, 'produtos'), orderBy('title')), (snapshot) => {
      const rawProducts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      const uniqueProducts: Product[] = [];
      const seenIds = new Set<string>();
      for (const p of rawProducts) {
        if (!seenIds.has(p.id)) {
          seenIds.add(p.id);
          uniqueProducts.push(p);
        }
      }
      setProducts(uniqueProducts);
      setLoading(false);
    });

    const unsubCategories = onSnapshot(query(collection(db, 'categorias'), orderBy('order', 'asc')), (snapshot) => {
      const rawCategories = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category));
      const uniqueCategories: Category[] = [];
      const seenIds = new Set<string>();
      for (const c of rawCategories) {
        if (!seenIds.has(c.id)) {
          seenIds.add(c.id);
          uniqueCategories.push(c);
        }
      }
      setCategories(uniqueCategories);
    });

    const unsubOrders = onSnapshot(query(collection(db, 'pedidos'), orderBy('createdAt', 'desc')), (snapshot) => {
      setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order)));
    });

    const unsubSides = onSnapshot(collection(db, 'acompanhamentos'), (snapshot) => {
      setSides(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Side)));
    });

    const unsubRecords = onSnapshot(collection(db, 'clientes_historico'), (snapshot) => {
      setCustomerRecords(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CustomerRecord)));
    });

    const unsubBlocked = onSnapshot(collection(db, 'bloqueios'), (snapshot) => {
      setBlockedCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BlockedCustomer)));
    });

    const unsubWaitlist = onSnapshot(query(collection(db, 'lista_espera'), orderBy('createdAt', 'desc')), (snapshot) => {
      setWaitlist(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WaitlistEntry)));
    });

    return () => {
      unsubProducts();
      unsubCategories();
      unsubOrders();
      unsubSides();
      unsubRecords();
      unsubBlocked();
      unsubWaitlist();
    };
  }, [isLoggedIn]);

  const handleDeptLogin = (dept: 'hair') => {
    const label = 'Cabelo';
    const deptPasswordInput = deptPasswords.hair;
    const correctPassword = settings.hairPassword;
    
    // Senha padrão específica por setor
    const defaultPassword = '1111';

    const targetPassword = correctPassword || defaultPassword;
    
    if (deptPasswordInput.trim() === targetPassword.trim()) {
      setDeptLoggedIn(prev => ({
        ...prev,
        hair: true
      }));
      toast.success(`Acesso liberado para ${label}!`);
    } else {
      toast.error('Senha do setor incorreta!');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const correctPassword = settings?.adminPassword || 'admin123';
    if (password === correctPassword) {
      try {
        await signInAnonymously(auth);
        setIsLoggedIn(true);
        toast.success('Login realizado com sucesso!');
      } catch (error) {
        console.error('Erro ao autenticar com Firebase:', error);
        toast.error('Erro ao conectar com o servidor. Tente novamente.');
      }
    } else {
      toast.error('Senha incorreta!');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, callback: (base64: string) => void, isGallery: boolean = false) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.src = reader.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const MAX_WIDTH = isGallery ? 800 : 1200;
          const MAX_HEIGHT = isGallery ? 800 : 1200;
          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL('image/jpeg', isGallery ? 0.5 : 0.7);
          callback(compressedBase64);
        };
      };
      reader.readAsDataURL(file);
    }
  };

  const saveSettings = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await setDoc(doc(db, 'configuracoes', 'geral'), settings);
      toast.success('Configurações salvas com sucesso!');
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Erro ao salvar configurações:', err);
      toast.error('Erro ao salvar configurações.');
    } finally {
      setTimeout(() => setIsSaving(false), 500);
    }
  };

  const generateSEO = async () => {
    if (!settings.businessDescription) {
      toast.error('Por favor, descreva seu negócio primeiro.');
      return;
    }
    setIsGeneratingSEO(true);
    try {
      const ai = new GoogleGenAI({ apiKey: (process.env as any).GEMINI_API_KEY });
      const prompt = `
        Você é um especialista sênior em SEO e marketing digital para salões de beleza.
        Baseado na descrição do negócio abaixo, forneça um relatório completo de SEO em Português.
        
        Descrição do Negócio: ${settings.businessDescription}
        
        O relatório deve incluir:
        1. 10 Palavras-chave de alto volume e baixa dificuldade.
        2. Uma sugestão de Título (Title Tag) irresistível.
        3. Uma Meta-Description otimizada.
        4. Dicas de conteúdo para o blog/redes sociais para atrair clientes locais.
        5. Dicas de como otimizar o Perfil da Empresa no Google (Google Meu Negócio).
        
        Formate o resultado em Markdown elegante, usando cabeçalhos, listas e negrito.
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      if (response.text) {
        const newReport = {
          id: Date.now().toString(),
          date: new Date().toLocaleString('pt-BR'),
          businessDescription: settings.businessDescription,
          analysis: response.text
        };
        const newSettings = { 
          ...settings, 
          seoAnalysis: response.text, 
          seoHistory: [newReport, ...(settings.seoHistory || [])]
        };
        setSettings(newSettings);
        await setDoc(doc(db, 'configuracoes', 'geral'), newSettings);
        toast.success('Relatório de SEO gerado com sucesso!');
      }
    } catch (error) {
      console.error('Erro ao gerar SEO:', error);
      toast.error('Falha ao gerar relatório de SEO. Verifique sua conexão.');
    } finally {
      setIsGeneratingSEO(false);
    }
  };

  const deleteSEOReport = async (reportId: string) => {
    const newHistory = settings.seoHistory?.filter(r => r.id !== reportId) || [];
    const newSettings = { 
      ...settings, 
      seoHistory: newHistory,
      // If deleting the current active analysis, set to most recent or empty
      seoAnalysis: settings.seoHistory?.find(r => r.id === reportId)?.analysis === settings.seoAnalysis 
        ? (newHistory[0]?.analysis || '') 
        : settings.seoAnalysis
    };
    setSettings(newSettings);
    await setDoc(doc(db, 'configuracoes', 'geral'), newSettings);
    toast.success('Relatório excluído.');
  };

  const handlePriceChange = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) {
      setPriceInput('0,00');
      setNewProduct(prev => ({ ...prev, price: 0 }));
      return;
    }
    const numericValue = parseInt(digits) / 100;
    const formatted = numericValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    setPriceInput(formatted);
    setNewProduct(prev => ({ ...prev, price: numericValue }));
  };

  const handleOldPriceChange = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) {
      setOldPriceInput('0,00');
      setNewProduct(prev => ({ ...prev, oldPrice: 0 }));
      return;
    }
    const numericValue = parseInt(digits) / 100;
    const formatted = numericValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    setOldPriceInput(formatted);
    setNewProduct(prev => ({ ...prev, oldPrice: numericValue }));
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!newProduct.title || !newProduct.categoryId) {
        toast.error(settings.language === 'en' ? 'Please fill in the title and category.' : 'Por favor, preencha o título e a categoria.');
        return;
      }

      const hours = parseInt(durationHours);
      const minutes = parseInt(durationMinutes);
      const totalDuration = ((isNaN(hours) ? 0 : hours) * 60) + (isNaN(minutes) ? 0 : minutes);

      const { id: dummyId, ...dataToSave } = newProduct as any;
      const productData = { 
        ...dataToSave, 
        department: currentDepartment || newProduct.department || 'hair'
      };

      if (isEditingProduct) {
        await setDoc(doc(db, 'produtos', isEditingProduct.id), {
          ...productData,
          duration: totalDuration
        }, { merge: true });
        setIsEditingProduct(null);
        toast.success(settings.language === 'en' ? 'Service updated successfully!' : 'Serviço atualizado com sucesso!');
      } else {
        await addDoc(collection(db, 'produtos'), { 
          ...productData, 
          isActive: true,
          duration: totalDuration 
        });
        toast.success(settings.language === 'en' ? 'Service added successfully!' : 'Serviço adicionado com sucesso!');
      }
      setNewProduct({ 
        title: '', description: '', price: 0, image: '', categoryId: '', isMeal: false,
        ingredients: '', allowedSides: [], isActive: true, oldPrice: 0, duration: 0, gender: 'feminino',
        variations: [], 
        priceType: 'fixed',
        requiresPhotoAnalysis: false
      });
      setPriceInput('');
      setOldPriceInput('');
      setDurationHours('0');
      setDurationMinutes('0');
    } catch (err: any) {
      console.error("Error saving service:", err);
      const errMessage = err?.message || String(err);
      toast.error(settings.language === 'en' 
        ? `Error saving service: ${errMessage}` 
        : `Erro ao salvar serviço: ${errMessage}`
      );
    }
  };

  const toggleProductStatus = async (product: Product) => {
    try {
      await setDoc(doc(db, 'produtos', product.id), { isActive: product.isActive === false ? true : false }, { merge: true });
    } catch (err) {
      alert('Erro ao alterar status do produto.');
    }
  };

  const moveCategory = async (id: string, direction: 'up' | 'down') => {
    const index = categories.findIndex(c => c.id === id);
    if (index === -1) return;
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === categories.length - 1) return;
    const otherIndex = direction === 'up' ? index - 1 : index + 1;
    const current = categories[index];
    const other = categories[otherIndex];
    const currentOrder = current.order ?? index;
    const otherOrder = other.order ?? otherIndex;
    let newCurrentOrder = otherOrder;
    let newOtherOrder = currentOrder;
    if (newCurrentOrder === newOtherOrder) {
      newCurrentOrder = direction === 'up' ? newOtherOrder - 1 : newOtherOrder + 1;
    }
    await updateDoc(doc(db, 'categorias', current.id), { order: newCurrentOrder });
    await updateDoc(doc(db, 'categorias', other.id), { order: newOtherOrder });
  };

  const handleAddSide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSide.name) return;
    try {
      if (isEditingSide) {
        await updateDoc(doc(db, 'acompanhamentos', isEditingSide.id), newSide);
        toast.success('Acompanhamento atualizado!');
      } else {
        await addDoc(collection(db, 'acompanhamentos'), newSide);
        toast.success('Acompanhamento adicionado!');
      }
      setNewSide({ name: '', price: 0 });
      setSidePriceInput('');
      setIsEditingSide(null);
    } catch (error) {
      toast.error('Erro ao salvar acompanhamento');
    }
  };

  const deleteSide = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Excluir Acompanhamento',
      message: 'Tem certeza que deseja excluir este acompanhamento?',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'acompanhamentos', id));
          toast.success('Acompanhamento excluído!');
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (error) {
          toast.error('Erro ao excluir');
        }
      }
    });
  };

  const handleSidePriceChange = (val: string) => {
    setSidePriceInput(val);
    const numeric = parseFloat(val.replace(',', '.'));
    if (!isNaN(numeric)) setNewSide({ ...newSide, price: numeric });
  };

  const handleAddCategory = async (e: React.FormEvent, dept?: 'hair' | 'makeup' | 'nails') => {
    e.preventDefault();
    try {
      if (!newCategory.title) {
        toast.error(settings.language === 'en' ? 'Please fill in the category title.' : 'Por favor, preencha o título da categoria.');
        return;
      }
      if (isEditingCategory) {
        await updateDoc(doc(db, 'categorias', isEditingCategory.id), { 
          title: newCategory.title,
          department: newCategory.department || dept
        });
        setIsEditingCategory(null);
        toast.success(settings.language === 'en' ? 'Category updated successfully!' : 'Categoria atualizada com sucesso!');
      } else {
        const maxOrder = categories.reduce((max, c) => Math.max(max, c.order || 0), 0);
        await addDoc(collection(db, 'categorias'), { 
          title: newCategory.title, 
          order: maxOrder + 1,
          department: dept || newCategory.department
        });
        toast.success(settings.language === 'en' ? 'Category added successfully!' : 'Categoria adicionada com sucesso!');
      }
      setNewCategory({ title: '', order: 0 });
    } catch (err: any) {
      toast.error('Erro ao salvar categoria.');
    }
  };

  const deleteProduct = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Excluir Produto',
      message: 'Deseja realmente excluir este produto?',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'produtos', id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          alert('Erro ao excluir produto.');
        }
      }
    });
  };

  const deleteCategory = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Excluir Categoria',
      message: 'Deseja realmente excluir esta categoria?',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'categorias', id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          alert('Erro ao excluir categoria.');
        }
      }
    });
  };

  const deleteOrder = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Excluir Pedido',
      message: 'Deseja realmente excluir este pedido?',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'pedidos', id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          alert('Erro ao excluir pedido.');
        }
      }
    });
  };

  const deleteCustomer = async (customer: any) => {
    const customerId = customer.phone || customer.email || customer.name;
    const customerOrders = orders.filter(o => (o.phone || o.email || o.customerName) === customerId);
    try {
      setIsSaving(true);
      for (const order of customerOrders) await deleteDoc(doc(db, 'pedidos', order.id));
      toast.success('Cliente e seus pedidos excluídos com sucesso!');
    } catch (error) {
      toast.error('Erro ao excluir cliente');
    } finally {
      setIsSaving(false);
      setConfirmModal(prev => ({ ...prev, isOpen: false }));
    }
  };

  const updateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const originalId = isEditingCustomer.phone || isEditingCustomer.email || isEditingCustomer.name;
    const customerOrders = orders.filter(o => (o.phone || o.email || o.customerName) === originalId);
    try {
      setIsSaving(true);
      
      // Atualiza pedidos
      for (const order of customerOrders) {
        await updateDoc(doc(db, 'pedidos', order.id), {
          customerName: editCustomerForm.name, 
          phone: editCustomerForm.phone, 
          email: editCustomerForm.email,
          birthday: editCustomerForm.birthday, 
          address: editCustomerForm.address,
          instagram: editCustomerForm.instagram
        });
      }

      // Atualiza ou cria registro no histórico (clientes_historico)
      const historyRecord = customerRecords.find(r => r.phone === originalId || r.phone === editCustomerForm.phone);
      if (historyRecord) {
        await updateDoc(doc(db, 'clientes_historico', historyRecord.id), {
          name: editCustomerForm.name,
          phone: editCustomerForm.phone,
          email: editCustomerForm.email,
          isBlocked: !!editCustomerForm.isBlocked
        });
      } else {
        await addDoc(collection(db, 'clientes_historico'), {
          name: editCustomerForm.name,
          phone: editCustomerForm.phone,
          email: editCustomerForm.email,
          isBlocked: !!editCustomerForm.isBlocked,
          formulas: []
        });
      }

      // Sincroniza com a coleção de bloqueios (mais segura para consulta pública)
      const cleanPhone = editCustomerForm.phone.replace(/\D/g, '');
      if (editCustomerForm.isBlocked) {
        await setDoc(doc(db, 'bloqueios', cleanPhone), { 
          blocked: true, 
          phone: editCustomerForm.phone, 
          cleanPhone: cleanPhone,
          name: editCustomerForm.name || '',
          email: editCustomerForm.email || '',
          reason: 'Bloqueado pelo cadastro do cliente',
          updatedAt: serverTimestamp() 
        });
      } else {
        await deleteDoc(doc(db, 'bloqueios', cleanPhone));
      }

      toast.success('Informações do cliente atualizadas!');
      setIsEditingCustomer(null);
    } catch (error) {
      console.error('Update customer error:', error);
      toast.error('Erro ao atualizar cliente');
    } finally {
      setIsSaving(false);
    }
  };

  // Blacklist Management Handlers
  const handleAddBlockedCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockedPhone.trim()) {
      toast.error('Por favor, informe o número de WhatsApp / telefone.');
      return;
    }
    const cleanPhone = newBlockedPhone.replace(/\D/g, '');
    if (cleanPhone.length < 8) {
      toast.error('Número de telefone inválido.');
      return;
    }

    try {
      await setDoc(doc(db, 'bloqueios', cleanPhone), {
        id: cleanPhone,
        phone: newBlockedPhone,
        cleanPhone: cleanPhone,
        name: newBlockedName.trim() || '',
        email: newBlockedEmail.trim() || '',
        reason: newBlockedReason.trim() || 'Bloqueio administrativo',
        blocked: true,
        createdAt: serverTimestamp()
      });

      // Also mark in customer record
      const existing = customerRecords.find(r => r.phone?.replace(/\D/g, '') === cleanPhone);
      if (existing) {
        await updateDoc(doc(db, 'clientes_historico', existing.id), { isBlocked: true });
      }

      setNewBlockedPhone('');
      setNewBlockedName('');
      setNewBlockedEmail('');
      setNewBlockedReason('');
      toast.success('Número adicionado à lista de bloqueio!');
    } catch (error) {
      console.error('Erro ao bloquear número:', error);
      toast.error('Erro ao salvar bloqueio.');
    }
  };

  const handleRemoveBlockedCustomer = async (blockedId: string) => {
    try {
      await deleteDoc(doc(db, 'bloqueios', blockedId));
      const existing = customerRecords.find(r => r.phone?.replace(/\D/g, '') === blockedId);
      if (existing) {
        await updateDoc(doc(db, 'clientes_historico', existing.id), { isBlocked: false });
      }
      toast.success('Número desbloqueado com sucesso!');
    } catch (error) {
      console.error('Erro ao remover bloqueio:', error);
      toast.error('Erro ao desbloquear número.');
    }
  };

  // Waitlist Management Handlers
  const handleUpdateWaitlistStatus = async (id: string, status: 'pending' | 'contacted' | 'resolved' | 'cancelled') => {
    try {
      try {
        await updateDoc(doc(db, 'lista_espera', id), { status, updatedAt: serverTimestamp() });
      } catch {
        await updateDoc(doc(db, 'pedidos', id), { status, updatedAt: serverTimestamp() });
      }
      toast.success('Status da lista de espera atualizado!');
    } catch (error) {
      console.error('Erro ao atualizar lista de espera:', error);
      toast.error('Erro ao atualizar status.');
    }
  };

  const handleDeleteWaitlistEntry = async (id: string) => {
    try {
      try {
        await deleteDoc(doc(db, 'lista_espera', id));
      } catch {
        await deleteDoc(doc(db, 'pedidos', id));
      }
      toast.success('Registro removido da lista de espera!');
    } catch (error) {
      console.error('Erro ao excluir item da lista:', error);
      toast.error('Erro ao excluir registro.');
    }
  };

  const handleScheduleFromWaitlist = (entry: WaitlistEntry) => {
    let defaultTime = '09:00';
    if (entry.preferredShift === 'morning') defaultTime = '09:00';
    else if (entry.preferredShift === 'afternoon') defaultTime = '14:00';
    else if (entry.preferredShift === 'evening') defaultTime = '18:00';

    const cleanServiceName = (entry.serviceName || '').trim().toLowerCase();
    const matchedProduct = products.find(p => 
      cleanServiceName && (
        p.title.toLowerCase().trim() === cleanServiceName ||
        p.title.toLowerCase().includes(cleanServiceName) ||
        cleanServiceName.includes(p.title.toLowerCase().trim())
      )
    );

    const initialItems = matchedProduct ? [{
      productId: matchedProduct.id,
      title: matchedProduct.title,
      price: matchedProduct.price,
      quantity: 1,
      department: matchedProduct.department || 'hair',
      durationMinutes: matchedProduct.duration || 60,
      sides: []
    }] : [];

    const initialTotal = matchedProduct ? matchedProduct.price : 0;
    const targetDate = entry.preferredDate || new Date().toISOString().split('T')[0];

    setEditOrderForm({
      customerName: entry.customerName || '',
      phone: entry.phone || '',
      email: entry.email || '',
      instagram: '',
      birthday: '',
      observation: `[Agendado a partir da Lista de Espera]\nServiço desejado: ${entry.serviceName || 'Não especificado'}${entry.notes ? `\nObs do cliente: ${entry.notes}` : ''}`,
      items: initialItems,
      total: initialTotal,
      status: 'pending',
      appointmentDate: targetDate,
      pickupDate: targetDate,
      appointmentTime: defaultTime,
      department: matchedProduct?.department || 'hair',
      orderLanguage: settings.language || 'pt'
    } as any);

    setIsEditingOrder('new' as any);
    toast.success(`Abrindo agendamento para ${entry.customerName}!`);
  };

  const handleEditOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditingOrder) return;
    try {
      if ((isEditingOrder as any) === 'new') {
        const orderData = {
          ...editOrderForm,
          createdAt: serverTimestamp(),
          total: editOrderForm.total || 0,
          status: editOrderForm.status || 'pending',
          items: editOrderForm.items || [],
          orderLanguage: settings.language || 'pt'
        };
        // Remove left-over internal fields if any
        delete (orderData as any).street;
        delete (orderData as any).number;
        delete (orderData as any).zipCode;
        delete (orderData as any).city;
        
        await addDoc(collection(db, 'pedidos'), orderData);
      } else {
        await updateDoc(doc(db, 'pedidos', isEditingOrder.id), editOrderForm);
      }
      setIsEditingOrder(null);
      toast.success((isEditingOrder as any) === 'new' ? 'Agendamento criado!' : 'Agendamento atualizado!');
    } catch (err) {
      toast.error('Erro ao salvar agendamento.');
    }
  };

  const toggleOrder = (orderId: string) => {
    setExpandedOrders(prev => prev.includes(orderId) ? prev.filter(id => id !== orderId) : [...prev, orderId]);
  };

  const copyLink = () => {
    const url = `${window.location.origin}/?slug=${settings?.slug || 'easy-menu'}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const printOrder = (order: Order) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const dateStr = order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString('pt-BR') : 'N/A';
    let itemsHtml = order.items.map(item => {
        const priceFormatted = (item.price * item.quantity).toFixed(2);
        const priceFinal = settings.currency === 'USD' ? priceFormatted : priceFormatted.replace('.', ',');
        return `
      <div style="display: flex; justify-content: space-between; border-bottom: 1px dashed #ccc; padding: 4px 0;">
        <span>${item.quantity}x ${item.title}</span>
        <span>${currencySymbol} ${priceFinal}</span>
      </div>
      ${item.mealOptions ? `
        <div style="font-size: 10px; color: #666; margin-left: 10px; margin-bottom: 4px;">
          ${item.mealOptions.removals.length > 0 ? `<div>Remover: ${item.mealOptions.removals.join(', ')}</div>` : ''}
          ${item.mealOptions.sides.length > 0 ? `<div>Acompanhamentos: ${item.mealOptions.sides.map(s => s.name).join(', ')}</div>` : ''}
        </div>
      ` : ''}
    `;
    }).join('');
    printWindow.document.write(`
      <html>
        <head>
          <title>Comanda - ${order.customerName}</title>
          <style>
            body { font-family: 'Courier New', Courier, monospace; width: 80mm; padding: 5mm; margin: 0; }
            .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 10px; }
            .section { margin-bottom: 10px; }
            .label { font-weight: bold; font-size: 12px; }
            .value { font-size: 12px; }
            .total { text-align: right; font-weight: bold; font-size: 16px; border-top: 2px solid #000; padding-top: 10px; margin-top: 10px; }
          </style>
        </head>
        <body>
          <div class="header"><h2>${settings.brandName}</h2><p>${dateStr}</p></div>
          <div class="section"><div class="label">CLIENTE:</div><div class="value">${order.customerName}</div></div>
          <div class="section"><div class="label">TELEFONE:</div><div class="value">${order.phone}</div></div>
          <div class="section"><div class="label">ENDEREÇO:</div><div class="value">${order.address}</div></div>
          <div class="section"><div class="label">ITENS:</div><div>${itemsHtml}</div></div>
          <div class="total">TOTAL: ${currencySymbol} ${settings.currency === 'USD' ? order.total.toFixed(2) : order.total.toFixed(2).replace('.', ',')}</div>
          <script>window.onload = () => { window.print(); window.onafterprint = () => window.close(); };</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const formatDateAmerican = (dateStr?: string) => {
    if (!dateStr) return 'N/A';
    if (dateStr.includes('-')) {
      const parts = dateStr.split('-');
      if (parts.length === 3 && parts[0].length === 4) {
        // YYYY-MM-DD -> MM/DD/YYYY
        return `${parts[1]}/${parts[2]}/${parts[0]}`;
      }
    }
    return dateStr;
  };

  const isBirthdayThisWeek = (birthdayStr: string, orderLanguage?: string) => {
    if (!birthdayStr) return false;
    const parts = birthdayStr.split('/');
    if (parts.length < 2) return false;
    let month, day;
    // MM/DD or MM/DD/YYYY format (American)
    month = parseInt(parts[0]) - 1;
    day = parseInt(parts[1]);
    
    // Safety check if month > 11 and day <= 12 (legacy DD/MM format)
    if (month > 11 && day <= 12) {
      const temp = month + 1;
      month = day - 1;
      day = temp;
    }

    if (isNaN(day) || isNaN(month) || month < 0 || month > 11) return false;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const bdayThisYear = new Date(today.getFullYear(), month, day);
    const diffDays = Math.ceil((bdayThisYear.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays >= 0 && diffDays <= 7) return true;
    const bdayNextYear = new Date(today.getFullYear() + 1, month, day);
    const diffDaysNext = Math.ceil((bdayNextYear.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diffDaysNext >= 0 && diffDaysNext <= 7;
  };

  const parseDateString = (str: string, lang: string) => {
    if (!str) return null;
    const separator = str.includes('/') ? '/' : (str.includes('-') ? '-' : null);
    if (!separator) return null;
    
    const parts = str.split(separator);
    if (parts.length !== 3) return null;
    
    let d: number, m: number, y: number;
    
    // Check if it's YYYY-MM-DD (standard HTML date input format)
    if (parts[0].length === 4) {
      y = parseInt(parts[0]);
      m = parseInt(parts[1]);
      d = parseInt(parts[2].split(' ')[0]); // Handle cases with time
    } 
    // Handle DD/MM/YYYY or MM/DD/YYYY
    else if (lang === 'en') {
      m = parseInt(parts[0]);
      d = parseInt(parts[1]);
      y = parseInt(parts[2].split(' ')[0]);
    } else {
      d = parseInt(parts[0]);
      m = parseInt(parts[1]);
      y = parseInt(parts[2].split(' ')[0]);
    }
    
    if (isNaN(d) || isNaN(m) || isNaN(y) || m > 12 || d > 31) return null;
    
    const date = new Date(y, m - 1, d);
    date.setHours(0, 0, 0, 0);
    return date;
  };

  const filteredOrders = orders.filter(order => {
    if ((order as any).isWaitlist) return false;
    const matchesSearch = order.customerName.toLowerCase().includes(orderSearch.toLowerCase());
    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
    let matchesDate = true;
    if (startDate || endDate) {
      let orderDate = order.pickupDate ? parseDateString(order.pickupDate, order.orderLanguage || settings.language || 'pt') : null;
      if (!orderDate && order.createdAt?.toDate) { orderDate = order.createdAt.toDate(); orderDate.setHours(0, 0, 0, 0); }
      if (orderDate) {
        if (startDate) { const start = parseDateString(startDate, settings.language || 'pt'); if (start && orderDate < start) matchesDate = false; }
        if (endDate) { const end = parseDateString(endDate, settings.language || 'pt'); if (end && orderDate > end) matchesDate = false; }
      } else matchesDate = false;
    }
    const matchesDept = orderDeptFilter === 'all' ||  order.items?.some(i => i.department === orderDeptFilter);
    return matchesSearch && matchesDate && matchesStatus && matchesDept;
  });

  const reminderOrders = useMemo(() => {
    if (!reminderMode) return [];
    
    // Determine the active department
    const activeDept = deptLoggedIn.hair ? 'hair' : deptLoggedIn.makeup ? 'makeup' : deptLoggedIn.nails ? 'nails' : null;
    
    const targetDate = new Date();
    if (reminderMode === '48h') targetDate.setDate(targetDate.getDate() + 2);
    targetDate.setHours(0, 0, 0, 0);

    return orders.filter(order => {
      // Filter by department if one is active
      const matchesDept = !activeDept || order.items?.some(i => i.department === activeDept);
      if (!matchesDept) return false;

      const orderDate = order.appointmentDate ? parseDateString(order.appointmentDate, order.orderLanguage || settings.language || 'pt') : null;
      return orderDate && orderDate.getTime() === targetDate.getTime();
    }).sort((a, b) => {
      const timeA = a.appointmentTime || '00:00';
      const timeB = b.appointmentTime || '00:00';
      return timeA.localeCompare(timeB);
    });
  }, [orders, reminderMode, settings.language, deptLoggedIn]);

  const getReminderMessage = (order: Order, type: 'today' | '48h') => {
    const brand = settings.brandName || 'ALINE CHAVES';
    const services = order.items.map(i => i.title).join(', ');
    const dateArr = order.items.map(i => i.appointmentDate || order.appointmentDate).filter(Boolean);
    const rawDate = dateArr.length > 0 ? dateArr[0] : (order.appointmentDate || order.pickupDate || '');
    const date = rawDate ? formatDateAmerican(rawDate) : '';
    const timeArr = order.items.map(i => i.appointmentTime || order.appointmentTime).filter(Boolean);
    const uniqueTimes = Array.from(new Set(timeArr));
    const time = uniqueTimes.length > 0 ? uniqueTimes.join(' / ') : (order.appointmentTime || '');
    
    let template = '';
    if (type === 'today') {
      template = settings.reminderTemplateToday || `Olá {nome}! 🌸 Passando da {marca} para confirmar seu horário de hoje:

📝 Agendamento:
{detalhes}

Já estamos te esperando! Até já. ✨`;
    } else {
      template = settings.reminderTemplate48h || `Olá {nome}! 🌸 Tudo bem? 

Passando da {marca} para lembrar do seu agendamento daqui a 2 dias (dia {data}):

📝 Agendamento:
{detalhes}

Podemos confirmar sua vinda? ✨`;
    }

    const details = `Serviços: ${services}\nHorário: ${time}`;

    return template
      .replace(/{nome}/g, order.customerName)
      .replace(/{marca}/g, brand)
      .replace(/{data}/g, date)
      .replace(/{detalhes}/g, details);
  };

  const getConfirmationMessage = (order: Order) => {
    const brand = settings.brandName || 'ALINE CHAVES';
    const services = order.items.length > 0 ? order.items.map(i => i.title).join(', ') : 'Serviços sob consulta';
    const rawDate = order.appointmentDate || order.pickupDate || '';
    const date = rawDate ? formatDateAmerican(rawDate) : 'A definir';
    const time = order.appointmentTime || 'A definir';
    
    return `Olá ${order.customerName}! 🌸\n\nConfirmamos seu agendamento na ${brand}:\n\n🗓️ Data: ${date}\n⏰ Horário: ${time}\n📝 Serviços: ${services}\n\nQualquer dúvida, estamos à disposição! ✨`;
  };

  const batchSummary = useMemo(() => {
    const summary: { [key: string]: number } = {};
    const sidesSummary: { [key: string]: number } = {};
    filteredOrders.forEach(order => {
      order.items.forEach(item => {
        summary[item.title] = (summary[item.title] || 0) + item.quantity;
        if (item.mealOptions?.sides) item.mealOptions.sides.forEach(side => sidesSummary[side.name] = (sidesSummary[side.name] || 0) + item.quantity);
      });
    });
    return { items: summary, sides: sidesSummary };
  }, [filteredOrders]);

  const currencySymbol = settings?.currency === 'USD' ? '$' : 'R$';

  if (!isLoggedIn) {
    return (
      <div className="flex-grow flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="glass p-8 rounded-3xl w-full max-w-md shadow-2xl">
          <div className="flex flex-col items-center mb-8">
            <div className="h-32 w-32 flex items-center justify-center mb-4 rounded-full overflow-hidden border-2 border-white shadow-md bg-white">
              <img src={settings?.logo || DEFAULT_LOGO} alt="Logo" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            </div>
            <h1 className="text-2xl font-serif font-bold opacity-90">Painel adm - ALINE CHAVES</h1>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <input type="password" placeholder="Senha de acesso" className="w-full p-4 rounded-xl border border-gray-300 focus:ring-2 outline-none" value={password} onChange={e => setPassword(e.target.value)} />
            <button type="submit" className="w-full py-4 rounded-xl text-white font-bold text-lg shadow-lg" style={{ backgroundColor: settings?.primaryColor || '#865d39' }}>Entrar</button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex-grow flex flex-col md:flex-row w-full overflow-x-hidden">
      <div className="w-full md:w-64 glass border-r border-white/20 p-4 md:p-6 flex flex-col gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-16 w-16 flex items-center justify-center rounded-full overflow-hidden border border-white/50 bg-white shadow-sm">
            <img src={settings?.logo || DEFAULT_LOGO} alt="Logo" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <span className="font-serif font-bold text-lg opacity-90">{settings?.brandName || 'ALINE CHAVES'}</span>
        </div>
        <nav className="flex flex-col gap-2">
          {[
            { id: 'orders', icon: History, label: 'Agendamentos' },
            { id: 'waitlist', icon: ListChecks, label: 'Lista de Espera' },
            { id: 'customers', icon: Users, label: 'Clientes' },
            { id: 'blacklist', icon: ShieldAlert, label: 'Bloqueio de Números' },
            { id: 'hair', icon: Scissors, label: settings.hairLabel || 'Cabelo' },
            { id: 'holidays', icon: Calendar, label: 'Feriados/Fechados' },
            { id: 'seo', icon: Globe, label: 'Assistente IA SEO' },
            { id: 'settings', icon: SettingsIcon, label: 'Configurações' }
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id as any)} className={cn("flex items-center gap-3 p-3 rounded-xl transition-all", activeTab === tab.id ? "text-white shadow-lg" : "hover:bg-white/30")} style={activeTab === tab.id ? { backgroundColor: settings?.primaryColor || '#865d39' } : {}}>
              <tab.icon size={20} /> {tab.label}
            </button>
          ))}
        </nav>
        <button onClick={() => { setIsLoggedIn(false); setIsAdmin(false); window.history.pushState({}, '', '/'); }} className="mt-auto flex items-center gap-3 p-3 rounded-xl hover:bg-red-50 text-red-600 transition-all font-bold">
          <LogOut size={20} /> Sair
        </button>
      </div>

      <main className="flex-grow p-4 md:p-10 overflow-y-auto overflow-x-hidden min-w-0">
        {activeTab === 'settings' && (
          <div className="max-w-3xl space-y-8 pb-10">
            <h2 className="text-3xl font-serif font-bold">Configurações</h2>

            {/* QR Code & Booking Link Section (Imagem 6) */}
            <div className="bg-white/90 backdrop-blur-md rounded-3xl border border-stone-200/80 shadow-xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-3 border-b border-stone-100 pb-4">
                <div className="p-3 bg-stone-900 text-white rounded-2xl">
                  <QrCode size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-serif font-bold text-stone-900">
                    Seu Link de Agendamento & QR Code
                  </h3>
                  <p className="text-xs text-stone-500 font-medium">
                    Compartilhe este QR Code ou link com seus clientes no Instagram, WhatsApp ou imprima para o seu estúdio.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[1fr_200px] gap-6 items-center">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      Link Direto do Aplicativo
                    </label>
                    <div className="flex items-center gap-2">
                      <input 
                        type="text" 
                        readOnly 
                        className="w-full p-3.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-mono text-stone-700 outline-none select-all"
                        value={`${typeof window !== 'undefined' ? window.location.origin : ''}${settings?.slug ? `/?slug=${settings.slug}` : ''}`}
                      />
                      <button 
                        onClick={copyLink}
                        className="px-4 py-3.5 bg-stone-900 text-white rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-stone-800 transition-all shrink-0 shadow-md"
                      >
                        {copied ? <CheckCircle2 size={16} className="text-green-400" /> : <Copy size={16} />}
                        {copied ? 'Copiado!' : 'Copiar'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      onClick={() => {
                        const url = `${typeof window !== 'undefined' ? window.location.origin : ''}${settings?.slug ? `/?slug=${settings.slug}` : ''}`;
                        const printWindow = window.open('', '_blank');
                        if (printWindow) {
                          printWindow.document.write(`
                            <html>
                              <head>
                                <title>QR Code - ${settings?.brandName || 'Aline Chaves'}</title>
                                <style>
                                  body { font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 90vh; text-align: center; margin: 0; padding: 20px; }
                                  .card { border: 2px solid #e5e5e5; border-radius: 24px; padding: 40px 30px; max-width: 360px; box-shadow: 0 10px 30px rgba(0,0,0,0.08); }
                                  h1 { font-size: 22px; margin: 10px 0 4px; text-transform: uppercase; letter-spacing: 2px; }
                                  p { font-size: 12px; color: #666; margin-bottom: 24px; text-transform: uppercase; letter-spacing: 1px; }
                                  .qr { display: flex; justify-content: center; margin: 20px 0; }
                                  .scan { font-size: 11px; font-weight: bold; letter-spacing: 2px; color: #111; margin-top: 16px; border-top: 1px dashed #ddd; padding-top: 16px; }
                                </style>
                              </head>
                              <body>
                                <div class="card">
                                  <h1>${settings?.brandName || 'ALINE CHAVES'}</h1>
                                  <p>${settings?.hairLabel || 'Cabelo'} • Agendamento Online</p>
                                  <div class="qr">
                                    <img src="https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(url)}" width="220" height="220" alt="QR Code" />
                                  </div>
                                  <div class="scan">APONTE A CÂMERA PARA AGENDAR</div>
                                </div>
                                <script>window.onload = function() { window.print(); }</script>
                              </body>
                            </html>
                          `);
                          printWindow.document.close();
                        }
                      }}
                      className="px-4 py-2.5 bg-white border border-stone-200 text-stone-800 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-stone-50 transition-all shadow-sm"
                    >
                      <Printer size={16} /> Imprimir Plaquinha com QR Code
                    </button>
                    <a
                      href={`${typeof window !== 'undefined' ? window.location.origin : ''}${settings?.slug ? `/?slug=${settings.slug}` : ''}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2.5 bg-stone-100 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-stone-200 transition-all"
                    >
                      <ExternalLink size={16} /> Visualizar como Cliente
                    </a>
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center p-5 bg-stone-50 rounded-2xl border border-stone-200/80 shadow-inner">
                  <div className="p-3 bg-white rounded-2xl border border-stone-200 shadow-md">
                    <QRCodeSVG 
                      value={`${typeof window !== 'undefined' ? window.location.origin : ''}${settings?.slug ? `/?slug=${settings.slug}` : ''}`}
                      size={140}
                      level="H"
                      includeMargin={true}
                    />
                  </div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-stone-500 mt-2.5">
                    SCAN TO BOOK
                  </span>
                </div>
              </div>
            </div>

            <div className="glass p-6 rounded-2xl space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Logo</label>
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-20 rounded-full bg-white p-1 border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                      <img src={settings?.logo} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                    <div className="flex flex-col gap-2">
                      <div className="flex gap-2">
                        <input type="file" id="logo-upload" accept="image/*" onChange={e => handleFileChange(e, (b64) => setSettings({...settings, logo: b64}))} className="hidden" />
                        <label htmlFor="logo-upload" className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-bold cursor-pointer hover:bg-gray-50 text-black">Selecionar</label>
                        <button 
                          onClick={() => setSettings({...settings, logo: DEFAULT_LOGO})}
                          className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-bold hover:bg-gray-50 text-black"
                        >
                          Voltar imagem padrão
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Cor Primária</label>
                  <div className="flex items-center gap-3">
                    <input type="color" value={settings?.primaryColor || '#865d39'} onChange={e => setSettings({...settings, primaryColor: e.target.value})} className="w-12 h-12 p-1 rounded-lg cursor-pointer border border-gray-200" />
                    <input type="text" className="flex-grow p-3 rounded-xl border border-gray-300 font-mono text-sm bg-white/50" value={settings?.primaryColor || ''} onChange={e => setSettings({...settings, primaryColor: e.target.value})} />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Cor do Vidro (Glass Background)</label>
                  <div className="flex items-center gap-3">
                    <input type="color" value={settings?.glassColor || '#ffffff'} onChange={e => setSettings({...settings, glassColor: e.target.value})} className="w-12 h-12 p-1 rounded-lg cursor-pointer border border-gray-200" />
                    <input type="text" className="flex-grow p-3 rounded-xl border border-gray-300 font-mono text-sm bg-white/50" value={settings?.glassColor || ''} onChange={e => setSettings({...settings, glassColor: e.target.value})} />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Cor do Texto</label>
                  <div className="flex items-center gap-3">
                    <input type="color" value={settings?.textColor || '#000000'} onChange={e => setSettings({...settings, textColor: e.target.value})} className="w-12 h-12 p-1 rounded-lg cursor-pointer border border-gray-200" />
                    <input type="text" className="flex-grow p-3 rounded-xl border border-gray-300 font-mono text-sm bg-white/50" value={settings?.textColor || ''} onChange={e => setSettings({...settings, textColor: e.target.value})} />
                  </div>
                </div>
              </div>

              <div className="space-y-6 pt-6 border-t border-black/5">
                <div className="flex items-center gap-2 mb-2">
                  <Layers size={18} className="opacity-60" />
                  <h3 className="text-lg font-serif font-bold">Personalização dos Setores</h3>
                </div>
                <p className="text-xs opacity-50 -mt-4">Altere os nomes e as imagens da tela inicial do cliente.</p>
                
                <div className="grid grid-cols-1 md:grid-cols-1 gap-6">
                  {[
                    { key: 'hair', defaultLabel: 'Cabelo', icon: Scissors }
                  ].map(dept => (
                    <div key={dept.key} className="space-y-4 p-4 glass rounded-2xl border border-white">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <dept.icon size={16} />
                          <span className="text-xs font-bold uppercase tracking-wider">{(settings as any)[`${dept.key}Label`] || dept.defaultLabel}</span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input 
                            type="checkbox" 
                            className="sr-only peer" 
                            checked={(settings as any)[`show${dept.key.charAt(0).toUpperCase() + dept.key.slice(1)}`] !== false}
                            onChange={e => setSettings({...settings, [`show${dept.key.charAt(0).toUpperCase() + dept.key.slice(1)}`]: e.target.checked})}
                          />
                          <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-green-600"></div>
                        </label>
                      </div>
                      
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold opacity-40 uppercase">Nome do Setor</label>
                        <input 
                          type="text" 
                          className="w-full p-2 text-sm rounded-lg border border-gray-200" 
                          value={(settings as any)[`${dept.key}Label`] || dept.defaultLabel} 
                          onChange={e => setSettings({...settings, [`${dept.key}Label`]: e.target.value})} 
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold opacity-40 uppercase">Imagem/Ícone</label>
                        <div className="flex items-center gap-2">
                          <div className="w-10 h-12 rounded border bg-white overflow-hidden flex items-center justify-center">
                            <img 
                              src={(settings as any)[`${dept.key}Icon`] || `https://i.ibb.co/${dept.key === 'hair' ? 'C3yNR5zM/black-hair.png' : dept.key === 'makeup' ? 'Qg2PjTC/make.png' : 'Xx8KrB9k/unhas.png'}`} 
                              alt="Preview" 
                              className="w-full h-full object-cover" 
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <input type="file" id={`sett-${dept.key}-icon`} accept="image/*" className="hidden" onChange={e => handleFileChange(e, (b64) => setSettings({...settings, [`${dept.key}Icon`]: b64}))} />
                          <label htmlFor={`sett-${dept.key}-icon`} className="px-3 py-1 bg-white border rounded text-[10px] font-bold hover:bg-gray-50 cursor-pointer">Trocar</label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Nome da Marca</label>
                  <textarea 
                    rows={2}
                    className="w-full p-3 rounded-xl border border-gray-300 resize-none" 
                    value={settings?.brandName || ''} 
                    onChange={e => handleBrandNameChange(e.target.value)} 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Slug (URL)</label>
                  <input type="text" className="w-full p-3 rounded-xl border border-gray-300" value={settings?.slug || ''} onChange={e => setSettings({...settings, slug: slugify(e.target.value)})} />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-2 col-span-1">
                    <label className="text-sm font-bold uppercase opacity-60">DDI</label>
                    <select className="w-full p-3 rounded-xl border border-gray-300 bg-white" value={settings?.whatsappCountryCode || ''} onChange={e => {
                      const newDdi = e.target.value;
                      setSettings(prev => ({ ...prev, whatsappCountryCode: newDdi }));
                      // Re-mask existing number with new DDI
                      if (settings.whatsappNumber) {
                        const digits = settings.whatsappNumber.replace(/\D/g, '');
                        let formatted = digits;
                        if (newDdi === '+55') {
                          if (digits.length <= 11) {
                            formatted = digits.replace(/^(\d{2})(\d)/g, '($1) $2');
                            formatted = formatted.replace(/(\d{5})(\d)/, '$1-$2');
                          } else {
                            formatted = digits.slice(0, 11).replace(/^(\d{2})(\d)/g, '($1) $2');
                            formatted = formatted.replace(/(\d{5})(\d)/, '$1-$2');
                          }
                        } else if (newDdi === '+1') {
                          if (digits.length <= 10) {
                            formatted = digits.replace(/^(\d{3})(\d)/g, '($1) $2');
                            formatted = formatted.replace(/(\d{3})(\d)/, '$1-$2');
                          } else {
                            formatted = digits.slice(0, 10).replace(/^(\d{3})(\d)/g, '($1) $2');
                            formatted = formatted.replace(/(\d{3})(\d)/, '$1-$2');
                          }
                        }
                        setSettings(prev => ({ ...prev, whatsappNumber: formatted, whatsappCountryCode: newDdi }));
                      }
                    }}>
                      <option value="+55">BR (+55)</option>
                      <option value="+1">USA (+1)</option>
                    </select>
                  </div>
                  <div className="space-y-2 col-span-2">
                    <label className="text-sm font-bold uppercase opacity-60">WhatsApp</label>
                    <input type="text" className="w-full p-3 rounded-xl border border-gray-300" value={settings?.whatsappNumber || ''} onChange={e => handleWhatsappChange(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Idioma</label>
                  <select className="w-full p-3 rounded-xl border border-gray-300 bg-white" value={settings?.language} onChange={e => setSettings({...settings, language: e.target.value as any})}>
                    <option value="pt">Português</option>
                    <option value="en">Inglês</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold uppercase opacity-60">Slogan</label>
                <textarea rows={2} className="w-full p-3 rounded-xl border border-gray-300" value={settings?.slogan || ''} onChange={e => setSettings({...settings, slogan: e.target.value})} />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold uppercase opacity-60">Slogan do Pop-up de Boas Vindas</label>
                <textarea 
                  rows={2} 
                  className="w-full p-3 rounded-xl border border-gray-300" 
                  value={settings?.welcomeSlogan || ''} 
                  placeholder="Welcome to your moment of care. Choose how you want to start:"
                  onChange={e => setSettings({...settings, welcomeSlogan: e.target.value})} 
                />
              </div>

              <div className="space-y-4">
                <label className="text-sm font-bold uppercase opacity-60">Slogans por Setor</label>
                <div className="grid grid-cols-1 md:grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold opacity-40 uppercase">{settings.hairLabel || 'CABELO'}</label>
                    <textarea rows={2} className="w-full p-3 rounded-xl border border-gray-300 text-xs" value={settings?.hairSlogan || 'Define your style'} onChange={e => setSettings({...settings, hairSlogan: e.target.value})} />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Mensagem WhatsApp (Pós Agendamento)</label>
                  <textarea rows={3} className="w-full p-3 rounded-xl border border-gray-300 text-sm" value={settings?.whatsappClosingMessage || ''} onChange={e => setSettings({...settings, whatsappClosingMessage: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Mensagem WhatsApp (Pós Atendimento)</label>
                  <textarea rows={3} className="w-full p-3 rounded-xl border border-gray-300 text-sm" value={settings?.whatsappPostAtendimentoMessage || ''} onChange={e => setSettings({...settings, whatsappPostAtendimentoMessage: e.target.value})} />
                </div>
              </div>

              {/* Quadro de Informações Importantes (Topo do Menu / Pré-Agendamento) */}
              <div className="space-y-4 pt-6 border-t border-black/5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-serif font-bold flex items-center gap-2">
                      <Sparkles size={18} className="text-amber-500" />
                      Quadro de Informações Importantes (Topo do Menu)
                    </h3>
                    <p className="text-xs text-stone-500">
                      Card translúcido e discreto no topo da tela de agendamento onde você coloca avisos importantes para as clientes lerem antes de agendar.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input 
                      type="checkbox" 
                      className="sr-only peer"
                      checked={settings?.showImportantNotes !== false}
                      onChange={e => setSettings({...settings, showImportantNotes: e.target.checked})}
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-stone-900"></div>
                    <span className="ml-2 text-xs font-bold text-stone-700">Ativar Quadro</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase opacity-60">Informações / Regras (uma por linha)</label>
                      <button
                        type="button"
                        onClick={() => {
                          setSettings({
                            ...settings,
                            importantNotesText: "Save time, eat better!\nOrders must be placed by Thursday for the following week\nMinimum order: 10 meals\nCheck delivery fee\n100% payment required to secure your order\nDelivery available in Joliet & Plainfield, IL\nDeliveries: Saturday & Sunday\nAn 8.75% sales tax will be added to the final total before payment."
                          });
                          toast.success('Exemplo carregado!');
                        }}
                        className="text-[11px] font-bold text-amber-700 hover:text-amber-900 underline"
                      >
                        Carregar exemplo da foto
                      </button>
                    </div>
                    <textarea 
                      rows={8} 
                      className="w-full p-4 rounded-2xl border border-gray-300 text-sm leading-relaxed focus:ring-2 focus:ring-black outline-none font-sans" 
                      value={settings?.importantNotesText || ''} 
                      onChange={e => setSettings({...settings, importantNotesText: e.target.value})} 
                      placeholder={"Escreva cada aviso em uma linha. Exemplo:\n\nSave time, eat better!\nOrders must be placed by Thursday for the following week\nMinimum order: 10 meals\nCheck delivery fee\n100% payment required to secure your order\nDelivery available in Joliet & Plainfield, IL\nDeliveries: Saturday & Sunday\nAn 8.75% sales tax will be added to the final total before payment."} 
                    />
                    <p className="text-[11px] text-stone-500 flex items-center gap-1.5">
                      <span>💡</span>
                      <span>Pressione <b>Enter</b> para adicionar uma nova linha. Cada linha ganha automaticamente o marcador de estrela/brilho.</span>
                    </p>
                  </div>

                  {/* Prévia idêntica ao design da foto */}
                  <div className="lg:col-span-5 space-y-2">
                    <label className="text-xs font-bold uppercase opacity-60">Prévia Visual Discreta</label>
                    <div className="p-6 rounded-[28px] bg-stone-300/40 backdrop-blur-md border border-white/60 shadow-lg">
                      {settings?.importantNotesText && settings.importantNotesText.trim() ? (
                        <div className="space-y-3">
                          {settings.importantNotesText.split('\n').map(l => l.trim()).filter(Boolean).map((line, idx) => (
                            <div key={idx} className="flex items-start gap-2.5 text-left">
                              <div className="mt-0.5 shrink-0 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]">
                                <svg className="w-3.5 h-3.5 fill-current text-white" viewBox="0 0 24 24">
                                  <path d="M12 0L14.8 9.2L24 12L14.8 14.8L12 24L9.2 14.8L0 12L9.2 9.2L12 0Z" />
                                </svg>
                              </div>
                              <span className="text-xs font-bold text-stone-900 leading-snug">{line}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-stone-500 text-xs font-medium">
                          Digite suas informações no campo ao lado para visualizar a prévia aqui.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-black/5">
                <div className="space-y-4">
                  <h3 className="text-sm font-bold uppercase opacity-60">Bloco de Informativo 1 (Checkout)</h3>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold opacity-40 uppercase">Título</label>
                    <input type="text" className="w-full p-3 rounded-xl border border-gray-300 text-sm" value={settings?.infoBlock1Title || ''} onChange={e => setSettings({...settings, infoBlock1Title: e.target.value})} placeholder="Ex: SEUS DADOS ESTÃO SEGUROS" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold opacity-40 uppercase">Texto</label>
                    <textarea rows={2} className="w-full p-3 rounded-xl border border-gray-300 text-sm" value={settings?.infoBlock1Text || ''} onChange={e => setSettings({...settings, infoBlock1Text: e.target.value})} placeholder="Ex: Utilizamos suas informações apenas para contato..." />
                  </div>
                </div>
                <div className="space-y-4">
                  <h3 className="text-sm font-bold uppercase opacity-60">Bloco de Informativo 2 (Checkout)</h3>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold opacity-40 uppercase">Título</label>
                    <input type="text" className="w-full p-3 rounded-xl border border-gray-300 text-sm" value={settings?.infoBlock2Title || ''} onChange={e => setSettings({...settings, infoBlock2Title: e.target.value})} placeholder="Ex: QUASE LÁ!" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold opacity-40 uppercase">Texto</label>
                    <textarea rows={2} className="w-full p-3 rounded-xl border border-gray-300 text-sm" value={settings?.infoBlock2Text || ''} onChange={e => setSettings({...settings, infoBlock2Text: e.target.value})} placeholder="Ex: Após preencher, nossa equipe entrará em contato..." />
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-black/5">
                <h3 className="text-lg font-serif font-bold">Modelos de Lembretes (Agendamentos)</h3>
                <p className="text-[10px] opacity-40 uppercase font-black">Use as tags: {"{nome}"}, {"{marca}"}, {"{data}"}, {"{detalhes}"}</p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold uppercase opacity-60">Lembrete de Hoje</label>
                    <textarea 
                      rows={5} 
                      className="w-full p-3 rounded-xl border border-gray-300 text-sm" 
                      value={settings?.reminderTemplateToday || ''} 
                      placeholder={`Ex: Olá {nome}! Confirmamos seu horário na {marca}.\n{detalhes}`}
                      onChange={e => setSettings({...settings, reminderTemplateToday: e.target.value})} 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold uppercase opacity-60">Lembrete de 48h</label>
                    <textarea 
                      rows={5} 
                      className="w-full p-3 rounded-xl border border-gray-300 text-sm" 
                      value={settings?.reminderTemplate48h || ''} 
                      placeholder={`Ex: Olá {nome}! Passando para lembrar do seu horário em {data}.\n{detalhes}`}
                      onChange={e => setSettings({...settings, reminderTemplate48h: e.target.value})} 
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold uppercase opacity-60">Imagem de Fundo</label>
                <div className="flex items-center gap-4">
                  {settings?.backgroundImage && (
                    <div className="w-20 h-12 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                      <img src={settings?.backgroundImage} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                  )}
                  <input type="file" id="bg-upload" accept="image/*" onChange={e => handleFileChange(e, (b64) => setSettings({...settings, backgroundImage: b64}))} className="hidden" />
                  <label htmlFor="bg-upload" className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-bold cursor-pointer hover:bg-gray-50 text-black">Selecionar Imagem</label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Moeda</label>
                  <select className="w-full p-3 rounded-xl border border-gray-300 bg-white" value={settings?.currency} onChange={e => setSettings({...settings, currency: e.target.value as any})}>
                    <option value="BRL">Real (R$)</option>
                    <option value="USD">Dólar ($)</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Idioma Principal</label>
                  <select className="w-full p-3 rounded-xl border border-gray-300 bg-white" value={settings?.language} onChange={e => setSettings({...settings, language: e.target.value as any})}>
                    <option value="pt">Português</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 overflow-hidden">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Senha Administrativa</label>
                  <input type="text" className="w-full p-3 rounded-xl border border-gray-300" value={settings?.adminPassword || ''} onChange={e => setSettings({...settings, adminPassword: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Liberar agendamentos até a data (Opcional)</label>
                  <input type="date" className="w-full p-3 rounded-xl border border-gray-300 bg-white" value={settings?.bookingLimitDate || ''} onChange={e => setSettings({...settings, bookingLimitDate: e.target.value})} />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-1 lg:grid-cols-1 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase opacity-60">Zelle QR</label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-lg bg-white p-1 border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                      {settings?.zelleQR ? (
                        <img src={settings.zelleQR} alt="Zelle QR" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="text-[10px] text-center opacity-40">Sem QR</div>
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <input type="file" id="zelle-upload" accept="image/*" onChange={e => handleFileChange(e, (b64) => setSettings({...settings, zelleQR: b64}))} className="hidden" />
                      <label htmlFor="zelle-upload" className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-[10px] font-bold cursor-pointer hover:bg-gray-50 text-black">Selecionar</label>
                      {settings?.zelleQR && (
                        <button onClick={() => setSettings({...settings, zelleQR: ''})} className="text-[10px] text-red-500 font-bold hover:underline">Remover</button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="glass rounded-3xl p-8 space-y-4">
                <h3 className="text-2xl font-serif font-medium">Link do Cardápio</h3>
                <div className="flex items-center gap-4">
                  <div className="flex-grow glass p-4 rounded-2xl font-mono text-sm break-all">{`${window.location.origin}/?slug=${settings?.slug || 'easy-menu'}`}</div>
                  <button onClick={copyLink} className="font-bold text-sm">{copied ? 'COPIADO!' : 'COPIAR'}</button>
                </div>
              </div>

              <button onClick={saveSettings} disabled={isSaving} className="flex items-center gap-2 px-8 py-3 rounded-xl text-white font-bold shadow-lg disabled:opacity-50" style={{ backgroundColor: settings?.primaryColor || '#865d39' }}>
                {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />} Salvar
              </button>
            </div>
          </div>
        )}
        {(activeTab === 'hair') && (
          <div className="space-y-12">
            {!deptLoggedIn[activeTab as 'hair'] ? (
              <DeptLogin 
                dept={activeTab as 'hair'} 
                settings={settings}
                password={deptPasswords[activeTab as 'hair']}
                onPasswordChange={(val) => setDeptPasswords(prev => ({ ...prev, [activeTab]: val }))}
                onLogin={() => handleDeptLogin(activeTab as 'hair')}
              />
            ) : (
              <>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-black text-white rounded-2xl shadow-lg">
                      {activeTab === 'hair' ? <Scissors size={32} /> : <Scissors size={32} />}
                    </div>
                    <div>
                      <h2 className="text-3xl font-serif font-bold uppercase">{activeTab === 'hair' ? 'Cabelo' : 'Cabelo'}</h2>
                      <p className="text-sm opacity-60">Gerencie horários e catálogo deste setor.</p>
                    </div>
                  </div>
                  
                  <div className="w-full sm:w-auto glass p-4 rounded-2xl border-2 flex flex-col sm:flex-row items-center gap-3" style={{ borderColor: settings.primaryColor + '20' }}>
                    <div className="text-center sm:text-left">
                      <h4 className="text-xs font-bold uppercase opacity-40">Senha do Setor</h4>
                      <p className="text-[10px] opacity-60">Acesso restrito a esta aba</p>
                    </div>
                    <div className="flex gap-2">
                      <input 
                        type="password" 
                        placeholder="Nova senha" 
                        className="w-24 p-2 rounded-lg border text-xs"
                        value={(activeTab === 'hair' ? settings.hairPassword : (settings as any).makeupPassword) || ''}
                        onChange={(e) => {
                          const key = activeTab === 'hair' ? 'hairPassword' : 'hairPassword';
                          setSettings({ ...settings, [key]: e.target.value });
                        }}
                      />
                      <button onClick={saveSettings} className="px-3 py-2 bg-black text-white rounded-lg text-[10px] font-bold">SALVAR</button>
                      <button onClick={() => setDeptLoggedIn(prev => ({ ...prev, [activeTab]: false }))} className="px-3 py-2 bg-gray-100 rounded-lg text-[10px] font-bold text-black">SAIR</button>
                    </div>
                  </div>
                </div>

                {/* Horários do Setor */}
            <div className="glass p-8 rounded-3xl space-y-6">
              <h3 className="text-xl font-serif font-bold flex items-center gap-2"><Calendar size={20} /> Horários de Funcionamento</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const).map(day => {
                  const dayLabels = {
                    monday: 'Segunda', tuesday: 'Terça', wednesday: 'Quarta',
                    thursday: 'Quinta', friday: 'Sexta', saturday: 'Sábado', sunday: 'Domingo'
                  };
                  
                  const hoursKey = activeTab === 'hair' ? 'hairWorkingHours' : 'hairWorkingHours';
                  const schedule = settings[hoursKey]?.[day] || { isOpen: true, start: '09:00', end: '18:00' };

                  return (
                    <div key={day} className="p-4 rounded-2xl bg-white/40 border border-white/50 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-sm">{dayLabels[day]}</span>
                        <button 
                          onClick={() => {
                            const newHours = { ...(settings[hoursKey] || {}) };
                            newHours[day] = { ...schedule, isOpen: !schedule.isOpen };
                            setSettings({ ...settings, [hoursKey]: newHours as any });
                          }}
                          className={cn(
                            "px-2 py-1 rounded-lg text-[10px] font-bold",
                            schedule.isOpen ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                          )}
                        >
                          {schedule.isOpen ? 'ABERTO' : 'FECHADO'}
                        </button>
                      </div>
                      {schedule.isOpen && (
                        <div className="flex items-center gap-2">
                          <input type="time" className="flex-1 p-2 rounded-lg border text-xs" value={schedule.start} onChange={e => {
                            const newHours = { ...(settings[hoursKey] || {}) };
                            newHours[day] = { ...schedule, start: e.target.value };
                            setSettings({ ...settings, [hoursKey]: newHours as any });
                          }} />
                          <span className="opacity-40 text-[10px]">até</span>
                          <input type="time" className="flex-1 p-2 rounded-lg border text-xs" value={schedule.end} onChange={e => {
                            const newHours = { ...(settings[hoursKey] || {}) };
                            newHours[day] = { ...schedule, end: e.target.value };
                            setSettings({ ...settings, [hoursKey]: newHours as any });
                          }} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <button onClick={saveSettings} disabled={isSaving} className="px-6 py-2 rounded-xl text-white font-bold text-sm shadow-md" style={{ backgroundColor: settings.primaryColor }}>
                Salvar Horários
              </button>
            </div>

            {/* Gerenciamento de Categorias do Setor */}
            <div className="space-y-6">
              <h3 className="text-xl font-serif font-bold flex items-center gap-2">
                <Layers size={20} /> Gerenciar Categorias de {activeTab === 'hair' ? 'Cabelo' : 'Cabelo'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <form 
                  onSubmit={(e) => handleAddCategory(e, activeTab as 'hair')} 
                  className="glass p-6 rounded-2xl flex flex-col gap-4"
                >
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      placeholder="Nova Categoria..." 
                      className="flex-grow p-3 rounded-xl border text-sm" 
                      value={newCategory.title} 
                      onChange={e => setNewCategory({...newCategory, title: e.target.value})} 
                    />
                    <button type="submit" className="px-5 py-3 rounded-xl text-white font-bold shadow-lg flex items-center justify-center transition-all hover:scale-105" style={{ backgroundColor: settings?.primaryColor || '#865d39' }}>
                      {isEditingCategory ? <Save size={18} /> : <Plus size={18} />}
                    </button>
                    {isEditingCategory && (
                      <button type="button" onClick={() => { setIsEditingCategory(null); setNewCategory({title: '', order: 0}); }} className="p-3 bg-white border text-black rounded-xl">
                        <X size={18} />
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] opacity-50 px-2 italic">* Adicione categorias para organizar seus serviços (ex: Cortes, Mechas, etc)</p>
                </form>

                <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                  {categories.filter(c => c.department === activeTab).length === 0 ? (
                    <div className="h-full flex items-center justify-center border-2 border-dashed border-black/5 rounded-2xl p-8 text-center">
                      <p className="text-xs opacity-40">Nenhuma categoria criada para este setor.</p>
                    </div>
                  ) : (
                    categories.filter(c => c.department === activeTab).map((cat, idx, filteredCats) => (
                      <div key={cat.id} className="bg-white/60 backdrop-blur-sm p-3 rounded-xl flex items-center justify-between border border-white/50 shadow-sm">
                        <div className="flex items-center gap-4">
                          <div className="flex flex-col">
                            <button type="button" onClick={() => moveCategory(cat.id, 'up')} disabled={idx === 0} className="p-1 disabled:opacity-20 hover:bg-black/5 rounded text-black"><ArrowUp size={12} /></button>
                            <button type="button" onClick={() => moveCategory(cat.id, 'down')} disabled={idx === filteredCats.length - 1} className="p-1 disabled:opacity-20 hover:bg-black/5 rounded text-black"><ArrowDown size={12} /></button>
                          </div>
                          <span className="font-bold text-sm">{cat.title}</span>
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => { setIsEditingCategory(cat); setNewCategory(cat); }} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><Edit2 size={16} /></button>
                          <button onClick={() => deleteCategory(cat.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={16} /></button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Catálogo do Setor */}
            <div className="space-y-8">
              <h3 className="text-xl font-serif font-bold flex items-center gap-2"><Package size={20} /> Serviços do Setor</h3>
              <form onSubmit={handleAddProduct} className="glass p-4 sm:p-8 rounded-2xl space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <input type="text" placeholder="Título do Serviço" className="w-full p-3 rounded-xl border border-gray-300" value={newProduct.title} onChange={e => setNewProduct({...newProduct, title: e.target.value})} />
                    <textarea placeholder="Descrição curta..." className="w-full p-3 rounded-xl border border-gray-300" rows={3} value={newProduct.description || ''} onChange={e => setNewProduct({...newProduct, description: e.target.value})} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold opacity-40 uppercase ml-2">Preço Base</label>
                        <input 
                          type="text" 
                          placeholder="Preço" 
                          className={cn("w-full p-3 rounded-xl border border-gray-300", newProduct.priceType === 'consult' && "opacity-50 pointer-events-none bg-gray-100")} 
                          value={priceInput} 
                          onChange={e => handlePriceChange(e.target.value)} 
                          disabled={newProduct.priceType === 'consult'}
                        />
                        <div className="flex gap-4 mt-2 px-2">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input 
                              type="checkbox" 
                              checked={newProduct.priceType === 'starting'} 
                              onChange={e => setNewProduct({...newProduct, priceType: e.target.checked ? 'starting' : 'fixed'})}
                            />
                            <span className="text-[10px] font-bold opacity-60 uppercase">A partir de</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input 
                              type="checkbox" 
                              checked={newProduct.priceType === 'consult'} 
                              onChange={e => {
                                if (e.target.checked) {
                                  setNewProduct({...newProduct, priceType: 'consult', price: 0});
                                  setPriceInput('0,00');
                                } else {
                                  setNewProduct({...newProduct, priceType: 'fixed'});
                                }
                              }}
                            />
                            <span className="text-[10px] font-bold opacity-60 uppercase">A consultar</span>
                          </label>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold opacity-40 uppercase ml-2">Duração</label>
                        <div className="flex gap-2">
                          <div className="flex-1">
                            <label className="text-[8px] opacity-40 uppercase ml-1">Horas</label>
                            <input type="number" placeholder="Hrs" className="w-full p-3 rounded-xl border border-gray-300" value={durationHours} onChange={e => setDurationHours(e.target.value)} />
                          </div>
                          <div className="flex-1">
                            <label className="text-[8px] opacity-40 uppercase ml-1">Minutos</label>
                            <input type="number" placeholder="Min" className="w-full p-3 rounded-xl border border-gray-300" value={durationMinutes} onChange={e => setDurationMinutes(e.target.value)} />
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    <div className="space-y-4 pt-4 border-t">
                      <div className="flex justify-between items-center">
                        <h4 className="text-sm font-bold opacity-60 uppercase">Variações (ex: Comprimento do Cabelo)</h4>
                        <button type="button" onClick={() => {
                            const v = newProduct.variations || [];
                            setNewProduct({...newProduct, variations: [...v, { name: '', price: 0, duration: 0 }]});
                          }} className="text-xs font-bold flex items-center gap-1 text-blue-600">
                          <Plus size={14} /> ADICIONAR
                        </button>
                      </div>
                      <div className="space-y-2">
                        {newProduct.variations?.map((v, i) => (
                          <div key={i} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end bg-black/5 p-3 rounded-xl">
                            <div className="sm:col-span-2">
                              <label className="text-[10px] font-bold">Opção</label>
                              <input type="text" className="w-full p-2 text-xs rounded-lg border" value={v.name} onChange={e => {
                                const newV = [...(newProduct.variations || [])];
                                newV[i].name = e.target.value;
                                setNewProduct({...newProduct, variations: newV});
                              }} />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold">+$</label>
                              <input type="number" className="w-full p-2 text-xs rounded-lg border" value={v.price} onChange={e => {
                                const newV = [...(newProduct.variations || [])];
                                newV[i].price = parseFloat(e.target.value) || 0;
                                setNewProduct({...newProduct, variations: newV});
                              }} />
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="flex-grow">
                                <label className="text-[10px] font-bold">+Minutos</label>
                                <input type="number" className="w-full p-2 text-xs rounded-lg border" value={v.duration} onChange={e => {
                                  const newV = [...(newProduct.variations || [])];
                                  newV[i].duration = parseInt(e.target.value) || 0;
                                  setNewProduct({...newProduct, variations: newV});
                                }} />
                              </div>
                              <button type="button" onClick={() => setNewProduct({...newProduct, variations: newProduct.variations?.filter((_, idx) => idx !== i)})} className="p-2 text-red-500 rounded-lg hover:bg-red-50">
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <select className="w-full p-3 rounded-xl border border-gray-300 bg-white" value={newProduct.categoryId} onChange={e => setNewProduct({...newProduct, categoryId: e.target.value})}>
                      <option value="">Categoria...</option>
                      {categories.filter(cat => !cat.department || cat.department === 'hair').map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.title}</option>
                      ))}
                    </select>
                    <div className="flex items-center gap-4">
                      <div className="w-24 h-24 rounded-xl bg-white border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                        {newProduct.image ? <img src={newProduct.image} className="w-full h-full object-cover" /> : <ImageIcon className="text-gray-300" size={32} />}
                      </div>
                      <div className="flex flex-col gap-2">
                        <input type="file" id="prod-img" accept="image/*" onChange={e => handleFileChange(e, (b64) => setNewProduct({...newProduct, image: b64}))} className="hidden" />
                        <label htmlFor="prod-img" className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-bold cursor-pointer text-black text-center shadow-sm">Escolher Imagem</label>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 py-2 border-t border-black/5 mt-2">
                        <label className="flex items-center gap-2 cursor-pointer group">
                          <div className={cn(
                            "w-10 h-6 rounded-full transition-colors relative",
                            newProduct.requiresPhotoAnalysis ? "bg-purple-600" : "bg-gray-200"
                          )}>
                            <div className={cn(
                              "absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform",
                              newProduct.requiresPhotoAnalysis && "translate-x-4"
                            )} />
                          </div>
                          <input 
                            type="checkbox" 
                            className="hidden" 
                            checked={newProduct.requiresPhotoAnalysis} 
                            onChange={e => setNewProduct({...newProduct, requiresPhotoAnalysis: e.target.checked})} 
                          />
                          <span className="text-xs font-bold uppercase opacity-60 group-hover:opacity-100 italic flex items-center gap-1">
                            <Sparkles size={12} className="text-purple-600" />
                            Requer Análise de Fotos (WhatsApp)
                          </span>
                        </label>
                    </div>
                  </div>
                </div>
                <div className="flex gap-4">
                  <button type="submit" className="px-8 py-3 rounded-xl text-white font-bold shadow-lg" style={{ backgroundColor: settings.primaryColor }}>{isEditingProduct ? 'Salvar Alterações' : 'Adicionar ao Catálogo'}</button>
                  {isEditingProduct && <button type="button" onClick={() => setIsEditingProduct(null)} className="px-8 py-3 rounded-xl bg-white border border-gray-300 font-bold hover:bg-gray-50 text-black">Cancelar</button>}
                </div>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.filter(p => !p.department || p.department === 'hair').map(product => (
                  <div key={product.id} className={cn("glass rounded-2xl overflow-hidden flex flex-col border", product.isActive === false ? "opacity-50 grayscale" : "border-white/20 shadow-sm")}>
                    <div className="h-48 relative">
                      <img src={product.image} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      <div className="absolute top-3 right-3 flex gap-2">
                        <button onClick={() => toggleProductStatus(product)} className="p-2 bg-white/95 rounded-full shadow-sm text-green-600 transition-transform active:scale-90">
                          {product.isActive === false ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                        <button onClick={() => { 
                          setIsEditingProduct(product); 
                          setNewProduct({...product, gender: product.gender || 'feminino', priceType: product.priceType || 'fixed', requiresPhotoAnalysis: product.requiresPhotoAnalysis || false}); 
                          setPriceInput(product.price.toString()); 
                          const h = Math.floor(product.duration / 60);
                          const m = product.duration % 60;
                          setDurationHours(h.toString());
                          setDurationMinutes(m.toString());
                        } } className="p-2 bg-white/95 rounded-full shadow-sm text-blue-600 transition-transform active:scale-90"><Edit2 size={18} /></button>
                        <button onClick={() => deleteProduct(product.id)} className="p-2 bg-white/95 rounded-full shadow-sm text-red-600 transition-transform active:scale-90"><Trash2 size={18} /></button>
                      </div>
                      {product.duration > 0 && (
                        <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-sm text-white px-2 py-1 rounded-lg text-[10px] font-bold">
                          {Math.floor(product.duration / 60) > 0 ? `${Math.floor(product.duration / 60)}h ` : ''}{product.duration % 60} min
                        </div>
                      )}
                    </div>
                    <div className="p-5">
                      <h4 className="font-bold text-lg">{product.title}</h4>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-sm font-bold opacity-80">
                              {product.priceType === 'consult' ? 'A consultar' : 
                              `${product.priceType === 'starting' ? 'A partir de ' : ''}${currencySymbol} ${settings.currency === 'USD' ? product.price.toFixed(2) : product.price.toFixed(2).replace('.', ',')}`}
                            </span>
                            {product.oldPrice && product.oldPrice > 0 && product.priceType !== 'consult' && <span className="text-[10px] line-through opacity-40">{currencySymbol} {settings.currency === 'USD' ? product.oldPrice.toFixed(2) : product.oldPrice.toFixed(2).replace('.', ',')}</span>}
                          </div>
                      <div className="mt-3 pt-3 border-t border-black/5 flex justify-between items-center text-[10px] font-bold opacity-40 uppercase">
                        <span>{categories.find(c => c.id === product.categoryId)?.title || 'Sem Categoria'}</span>
                        <span>{product.gender}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            </>
            )}
          </div>
        )}

        {activeTab === 'holidays' && (
          <div className="max-w-3xl space-y-8">
            <div>
              <h2 className="text-3xl font-serif font-bold">Feriados e Bloqueios</h2>
              <p className="text-sm opacity-60">Datas específicas em que setores específicos ou o salão todo ficará fechado.</p>
            </div>
            
            <div className="glass p-6 rounded-2xl space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold opacity-60">Data Inicial</label>
                  <input 
                    type="date" 
                    className="w-full p-3 rounded-xl border border-gray-300" 
                    value={newHolidayDate} 
                    onChange={e => setNewHolidayDate(e.target.value)} 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold opacity-60">Data Final (Opcional para período)</label>
                  <input 
                    type="date" 
                    className="w-full p-3 rounded-xl border border-gray-300" 
                    value={newHolidayEndDate} 
                    onChange={e => setNewHolidayEndDate(e.target.value)} 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold opacity-60">Setor Afetado</label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'all', label: settings.hairLabel || 'Cabelo' },
                    ].map(dept => (
                      <button 
                        key={dept.id}
                        onClick={() => {
                          setNewHolidayDepts(['all']);
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-xs font-bold border transition-all bg-black text-white border-black"
                        )}
                      >
                        {dept.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <button 
                onClick={() => {
                  if (!newHolidayDate || newHolidayDepts.length === 0) {
                    toast.error('Preencha a data e selecione ao menos um setor');
                    return;
                  }
                  
                  let datesToAdd: string[] = [];
                  if (newHolidayEndDate) {
                    if (newHolidayEndDate < newHolidayDate) {
                      toast.error('A data final deve ser posterior ou igual à data inicial');
                      return;
                    }
                    const start = new Date(newHolidayDate + 'T12:00:00');
                    const end = new Date(newHolidayEndDate + 'T12:00:00');
                    const current = new Date(start);
                    while (current <= end) {
                      const yr = current.getFullYear();
                      const mo = String(current.getMonth() + 1).padStart(2, '0');
                      const dy = String(current.getDate()).padStart(2, '0');
                      datesToAdd.push(`${yr}-${mo}-${dy}`);
                      current.setDate(current.getDate() + 1);
                    }
                  } else {
                    datesToAdd.push(newHolidayDate);
                  }

                  const currentHolidays = settings.holidays || [];
                  const newHolidays = [...currentHolidays];
                  
                  datesToAdd.forEach(d => {
                    const exists = newHolidays.some(h => (typeof h === 'string' ? h === d : h.date === d));
                    if (!exists) {
                      newHolidays.push({ date: d, departments: newHolidayDepts });
                    }
                  });

                  setSettings({...settings, holidays: newHolidays});
                  setNewHolidayDate('');
                  setNewHolidayEndDate('');
                  setNewHolidayDepts(['all']);
                  toast.success(datesToAdd.length > 1 ? `${datesToAdd.length} dias bloqueados com sucesso!` : 'Bloqueio adicionado!');
                }}
                className="w-full py-4 rounded-xl text-white font-bold shadow-lg" 
                style={{ backgroundColor: settings.primaryColor }}
              >
                Adicionar Bloqueio
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {settings.holidays?.map((h, idx) => {
                const isLegacy = typeof h === 'string';
                const date = isLegacy ? h : h.date;
                const depts = isLegacy ? ['all'] : h.departments;
                const deptLabels = { all: settings.hairLabel || 'Cabelo', hair: settings.hairLabel || 'Cabelo', makeup: 'Maquiagem', nails: 'Unhas' };

                return (
                  <div key={idx} className="glass p-4 rounded-xl flex items-center justify-between border border-red-100 italic">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-3">
                        <Calendar size={16} className="text-red-500" />
                        <span className="font-bold text-sm">
                          {new Date(date + 'T12:00:00').toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <div className="flex gap-1 ml-7">
                        {depts.map(d => (
                          <span key={d} className="px-2 py-0.5 bg-red-50 text-red-600 text-[10px] font-bold rounded-full border border-red-100">
                            {deptLabels[d as keyof typeof deptLabels]}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        setSettings({...settings, holidays: settings.holidays?.filter((_, i) => i !== idx)});
                        toast.success('Bloqueio removido');
                      }}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
              {(!settings.holidays || settings.holidays.length === 0) && (
                <div className="col-span-full py-10 text-center opacity-40 italic">
                  Nenhuma data bloqueada manualmente.
                </div>
              )}
            </div>
            
            <div className="pt-6">
              <button onClick={saveSettings} className="px-8 py-3 rounded-xl text-white font-bold shadow-lg" style={{ backgroundColor: settings.primaryColor }}>
                Salvar Alterações de Feriados
              </button>
            </div>
          </div>
        )}

        {activeTab === 'seo' && (
          <div className="max-w-4xl space-y-8 pb-20">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h2 className="text-3xl font-serif font-bold flex items-center gap-2">
                  <SparklesAI className="text-pink-500" /> Assistente de SEO & Marketing com IA
                </h2>
                <p className="text-sm opacity-60">Use Inteligência Artificial para atrair mais clientes através do Google.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
              <div className="space-y-6">
                <div className="glass p-6 rounded-3xl space-y-4 border-2" style={{ borderColor: settings.primaryColor + '20' }}>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="p-2 rounded-lg bg-black text-white">
                      <Globe size={18} />
                    </div>
                    <h3 className="font-bold">O que é seu salão?</h3>
                  </div>
                  <p className="text-xs opacity-60 leading-relaxed">
                    Descreva seu negócio detalhadamente. Quanto mais informações você der (localização, especialidades, diferenciais), melhor será o relatório de SEO.
                  </p>
                  <textarea 
                    className="w-full p-4 rounded-xl border border-gray-200 bg-white/50 focus:bg-white transition-all outline-none min-h-[150px] text-sm"
                    placeholder="Ex: Salão de beleza localizado em Moema, especializado em mechas loiras e depilação a laser. Temos 10 anos de experiência e um ambiente luxuoso..."
                    value={settings.businessDescription || ''}
                    onChange={(e) => setSettings({ ...settings, businessDescription: e.target.value })}
                  />
                  <button 
                    onClick={generateSEO}
                    disabled={isGeneratingSEO}
                    className="w-full py-4 rounded-xl text-white font-bold flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
                    style={{ backgroundColor: settings.primaryColor }}
                  >
                    {isGeneratingSEO ? (
                      <>
                        <Loader2 className="animate-spin" size={18} />
                        Gerando Relatório Inteligente...
                      </>
                    ) : (
                      <>
                        <SparklesAI size={18} />
                        Gerar Estratégia de SEO com IA
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-6 max-h-[80vh] overflow-y-auto pr-2 custom-scrollbar">
                {settings.seoHistory && settings.seoHistory.length > 0 ? (
                  settings.seoHistory.map((report, idx) => (
                    <motion.div 
                      key={report.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      className="glass p-8 rounded-3xl border border-white/40 shadow-xl overflow-hidden relative group"
                    >
                      <div className="flex justify-between items-start mb-4">
                        <div className="text-[10px] font-bold opacity-30 uppercase tracking-widest bg-black/5 px-2 py-1 rounded">
                          Gerado em: {report.date}
                        </div>
                        <button 
                          onClick={() => deleteSEOReport(report.id)}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                          title="Excluir relatório"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      
                      <div className="markdown-body text-sm">
                        <ReactMarkdown>{report.analysis}</ReactMarkdown>
                      </div>
                    </motion.div>
                  ))
                ) : (
                  <div className="h-64 flex flex-col items-center justify-center border-2 border-dashed border-black/5 rounded-3xl text-center p-8">
                    <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                      <SparklesAI size={32} className="text-gray-300" />
                    </div>
                    <p className="text-sm font-bold opacity-40">Nenhum relatório salvo.</p>
                    <p className="text-[10px] opacity-30 mt-1">Preencha a descrição ao lado e clique em gerar.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="max-w-2xl space-y-8">
            <h2 className="text-3xl font-serif font-bold">Categorias</h2>
            <form onSubmit={handleAddCategory} className="glass p-6 rounded-2xl flex flex-col sm:flex-row gap-4">
              <input type="text" placeholder="Nome da categoria" className="flex-grow p-3 rounded-xl border" value={newCategory.title} onChange={e => setNewCategory({...newCategory, title: e.target.value})} />
              <select 
                className="p-3 rounded-xl border bg-white" 
                value={newCategory.department || ''} 
                onChange={e => setNewCategory({...newCategory, department: e.target.value as any || undefined})}
              >
                <option value="">Setor (Opcional)</option>
                <option value="hair">Cabelo</option>
                <option value="makeup">Maquiagem</option>
                <option value="nails">Unhas</option>
              </select>
              <button type="submit" className="px-6 py-3 rounded-xl text-white font-bold shadow-lg flex items-center justify-center" style={{ backgroundColor: settings?.primaryColor || '#865d39' }}>{isEditingCategory ? <Save /> : <Plus />}</button>
            </form>
            <div className="space-y-3">
              {categories.map((cat, idx) => (
                <div key={cat.id} className="glass p-4 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex flex-col">
                      <button onClick={() => moveCategory(cat.id, 'up')} disabled={idx === 0} className="p-1 disabled:opacity-20"><ArrowUp size={14} /></button>
                      <button onClick={() => moveCategory(cat.id, 'down')} disabled={idx === categories.length - 1} className="p-1 disabled:opacity-20"><ArrowDown size={14} /></button>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-bold">{cat.title}</span>
                      {cat.department && (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-black/5 w-fit uppercase opacity-50">
                          {cat.department === 'hair' ? 'Cabelo' : cat.department === 'makeup' ? 'Maquiagem' : 'Unhas'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setIsEditingCategory(cat); setNewCategory(cat); }} className="p-2 text-blue-600"><Edit2 size={18} /></button>
                    <button onClick={() => deleteCategory(cat.id)} className="p-2 text-red-600"><Trash2 size={18} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Waitlist (Lista de Espera) Tab */}
        {activeTab === 'waitlist' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-3xl font-serif font-bold flex items-center gap-3 text-stone-900">
                  <ListChecks className="text-stone-700" size={32} />
                  Lista de Espera
                </h2>
                <p className="text-xs text-stone-500 font-medium mt-1">
                  Clientes que registraram interesse em horários ou datas que estavam indisponíveis.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3.5 py-1.5 bg-stone-900 text-white rounded-xl text-xs font-bold shadow-sm">
                  {mergedWaitlist.filter(w => !w.status || w.status === 'pending').length} Pendentes
                </span>
                <span className="px-3.5 py-1.5 bg-stone-100 text-stone-700 border border-stone-200 rounded-xl text-xs font-bold">
                  {mergedWaitlist.length} Total
                </span>
              </div>
            </div>

            {/* Filter and Search */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-grow relative">
                <input 
                  type="text" 
                  placeholder="Buscar por nome, telefone ou serviço na lista..." 
                  className="w-full p-3.5 pl-10 rounded-xl border border-stone-200 bg-white/90 text-sm focus:outline-none focus:ring-2 focus:ring-stone-400" 
                  value={waitlistSearch} 
                  onChange={e => setWaitlistSearch(e.target.value)} 
                />
                <ListChecks size={18} className="absolute left-3.5 top-4 text-stone-400" />
              </div>

              <div className="flex bg-white rounded-xl border border-stone-200 p-1 overflow-x-auto gap-1">
                {[
                  { id: 'all', label: 'Todos' },
                  { id: 'pending', label: 'Pendentes' },
                  { id: 'contacted', label: 'Contatados' },
                  { id: 'resolved', label: 'Atendidos' }
                ].map(item => (
                  <button 
                    key={item.id} 
                    onClick={() => setWaitlistStatusFilter(item.id as any)} 
                    className={cn(
                      "px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap",
                      waitlistStatusFilter === item.id ? "bg-stone-900 text-white shadow-sm" : "hover:bg-stone-100 text-stone-600"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* List of Waitlist entries */}
            <div className="space-y-3">
              {mergedWaitlist.filter(item => {
                const searchLower = waitlistSearch.toLowerCase();
                const matchesSearch = 
                  item.customerName?.toLowerCase().includes(searchLower) ||
                  item.phone?.includes(searchLower) ||
                  item.serviceName?.toLowerCase().includes(searchLower) ||
                  item.notes?.toLowerCase().includes(searchLower);
                
                const itemStatus = item.status || 'pending';
                const matchesStatus = waitlistStatusFilter === 'all' || itemStatus === waitlistStatusFilter;
                return matchesSearch && matchesStatus;
              }).map((entry) => {
                const cleanPhone = (entry.phone || '').replace(/\D/g, '');
                const status = entry.status || 'pending';
                const createdDate = entry.createdAt?.toDate ? entry.createdAt.toDate().toLocaleDateString('pt-BR') : '';

                const shiftLabel = 
                  entry.preferredShift === 'morning' ? 'Manhã' :
                  entry.preferredShift === 'afternoon' ? 'Tarde' :
                  entry.preferredShift === 'evening' ? 'Noite' : 'Qualquer Horário';

                const waMessage = `Olá ${entry.customerName}! Aqui é do salão ${settings?.brandName || 'Aline Chaves'}. Vi que você estava na nossa lista de espera para o serviço ${entry.serviceName || 'de cabelo'}. Surgiu uma vaga na nossa agenda, você tem interesse?`;

                return (
                  <div 
                    key={entry.id}
                    className="bg-white/95 backdrop-blur-md rounded-2xl border border-stone-200/90 shadow-md p-5 space-y-4 hover:shadow-lg transition-all"
                  >
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-stone-100 pb-4">
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-stone-900 text-white flex items-center justify-center font-bold text-base shadow-sm">
                          {entry.customerName?.charAt(0).toUpperCase() || 'C'}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-base text-stone-900">{entry.customerName}</h4>
                            <span className={cn(
                              "text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full",
                              status === 'pending' ? "bg-amber-100 text-amber-800" :
                              status === 'contacted' ? "bg-blue-100 text-blue-800" :
                              status === 'resolved' ? "bg-green-100 text-green-800" : "bg-stone-100 text-stone-600"
                            )}>
                              {status === 'pending' ? 'Pendente' : status === 'contacted' ? 'Contatado' : status === 'resolved' ? 'Atendido' : 'Cancelado'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-stone-500 font-mono mt-0.5">
                            <span>{entry.phone}</span>
                            {entry.email && <span>• {entry.email}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full md:w-auto flex-wrap sm:flex-nowrap">
                        <button
                          type="button"
                          onClick={() => handleScheduleFromWaitlist(entry)}
                          className="flex-1 md:flex-none px-4 py-2.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all active:scale-95"
                          title="Abrir Agendamento Manual com os dados do cliente"
                        >
                          <CalendarPlus size={16} />
                          Agendar Horário
                        </button>

                        <a 
                          href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMessage)}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => {
                            if (status === 'pending') {
                              handleUpdateWaitlistStatus(entry.id, 'contacted');
                            }
                          }}
                          className="flex-1 md:flex-none px-4 py-2.5 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all"
                        >
                          <MessageCircle size={16} fill="currentColor" />
                          Chamar no WhatsApp
                        </a>

                        <button 
                          onClick={() => handleDeleteWaitlistEntry(entry.id)}
                          className="p-2.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                          title="Excluir da lista"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs bg-stone-50/80 p-3.5 rounded-xl border border-stone-100">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">Serviço Desejado</span>
                        <span className="font-bold text-stone-800">{entry.serviceName || 'Não especificado'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">Data de Preferência</span>
                        <span className="font-bold text-stone-800">
                          {entry.preferredDate ? new Date(entry.preferredDate + 'T12:00:00').toLocaleDateString('pt-BR') : 'Qualquer data'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">Turno Preferido</span>
                        <span className="font-bold text-stone-800">{shiftLabel}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">Data do Registro</span>
                        <span className="font-medium text-stone-600">{createdDate || 'Recente'}</span>
                      </div>
                    </div>

                    {entry.notes && (
                      <div className="text-xs text-stone-600 bg-white p-3 rounded-xl border border-stone-100 italic">
                        <span className="font-bold text-stone-700 not-italic">Observação: </span>
                        {entry.notes}
                      </div>
                    )}

                    {/* Status actions */}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      {status !== 'pending' && (
                        <button 
                          onClick={() => handleUpdateWaitlistStatus(entry.id, 'pending')}
                          className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-[11px] font-bold transition-all"
                        >
                          Marcar como Pendente
                        </button>
                      )}
                      {status !== 'contacted' && (
                        <button 
                          onClick={() => handleUpdateWaitlistStatus(entry.id, 'contacted')}
                          className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-bold transition-all"
                        >
                          Marcar como Contatado
                        </button>
                      )}
                      {status !== 'resolved' && (
                        <button 
                          onClick={() => handleUpdateWaitlistStatus(entry.id, 'resolved')}
                          className="px-3 py-1.5 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg text-[11px] font-bold transition-all"
                        >
                          Marcar como Atendido
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {mergedWaitlist.length === 0 && (
                <div className="py-20 text-center bg-white/60 rounded-3xl border-2 border-dashed border-stone-200">
                  <div className="w-14 h-14 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-3 text-stone-400">
                    <ListChecks size={28} />
                  </div>
                  <h4 className="text-base font-serif font-bold text-stone-700">Nenhum cliente na lista de espera</h4>
                  <p className="text-xs text-stone-400 mt-1 max-w-sm mx-auto">
                    Quando um cliente tentar agendar e não encontrar horário, ele poderá se registrar na lista de espera.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Blacklist (Bloqueio de Números) Tab (Imagem 4) */}
        {activeTab === 'blacklist' && (
          <div className="max-w-4xl space-y-8">
            <div>
              <h2 className="text-3xl font-serif font-bold flex items-center gap-3 text-stone-900">
                <ShieldAlert className="text-red-600" size={32} />
                Bloqueio de Números (Blacklist)
              </h2>
              <p className="text-xs text-stone-500 font-medium mt-1">
                Cadastre números de WhatsApp e clientes que você deseja impedir de agendar no aplicativo.
              </p>
            </div>

            {/* Block Form Card */}
            <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-stone-200/90 shadow-xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-3 border-b border-stone-100 pb-4">
                <div className="p-2.5 bg-red-50 text-red-600 rounded-xl">
                  <PhoneOff size={20} />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-lg text-stone-900">Adicionar Novo Bloqueio</h3>
                  <p className="text-xs text-stone-500">O sistema impedirá agendamentos deste telefone automaticamente.</p>
                </div>
              </div>

              <form onSubmit={handleAddBlockedCustomer} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      WhatsApp / Telefone <span className="text-red-500">*</span>
                    </label>
                    <input 
                      type="text" 
                      placeholder={settings.whatsappCountryCode === '+1' ? "(000) 000-0000" : "(00) 00000-0000"}
                      className="w-full p-3.5 rounded-xl border border-stone-200 bg-stone-50/50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-400 font-mono"
                      value={newBlockedPhone}
                      onChange={e => setNewBlockedPhone(formatPhoneNumber(e.target.value, settings.whatsappCountryCode || '+1'))}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      Nome do Cliente (Opcional)
                    </label>
                    <input 
                      type="text" 
                      placeholder="Ex: João da Silva"
                      className="w-full p-3.5 rounded-xl border border-stone-200 bg-stone-50/50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-400"
                      value={newBlockedName}
                      onChange={e => setNewBlockedName(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      E-mail (Opcional)
                    </label>
                    <input 
                      type="email" 
                      placeholder="cliente@email.com"
                      className="w-full p-3.5 rounded-xl border border-stone-200 bg-stone-50/50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-400"
                      value={newBlockedEmail}
                      onChange={e => setNewBlockedEmail(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      Motivo do Bloqueio (Opcional)
                    </label>
                    <input 
                      type="text" 
                      placeholder="Ex: Não compareceu a múltiplos agendamentos"
                      className="w-full p-3.5 rounded-xl border border-stone-200 bg-stone-50/50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-400"
                      value={newBlockedReason}
                      onChange={e => setNewBlockedReason(e.target.value)}
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button 
                    type="submit"
                    className="px-6 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg hover:shadow-red-200 transition-all cursor-pointer"
                  >
                    <ShieldAlert size={16} />
                    BLOQUEAR NÚMERO
                  </button>
                </div>
              </form>
            </div>

            {/* List of Blocked Numbers */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h3 className="font-serif font-bold text-xl text-stone-900">
                  Números Bloqueados ({blockedCustomers.length})
                </h3>
                <div className="w-full sm:w-72 relative">
                  <input 
                    type="text" 
                    placeholder="Buscar bloqueio..."
                    className="w-full p-3 pl-9 rounded-xl border border-stone-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-stone-400"
                    value={blockedSearch}
                    onChange={e => setBlockedSearch(e.target.value)}
                  />
                  <ShieldAlert size={15} className="absolute left-3 top-3.5 text-stone-400" />
                </div>
              </div>

              <div className="space-y-2.5">
                {blockedCustomers.filter(b => {
                  const s = blockedSearch.toLowerCase();
                  return (
                    (b.phone && b.phone.includes(s)) ||
                    (b.cleanPhone && b.cleanPhone.includes(s)) ||
                    (b.name && b.name.toLowerCase().includes(s)) ||
                    (b.reason && b.reason.toLowerCase().includes(s))
                  );
                }).map(item => (
                  <div 
                    key={item.id}
                    className="bg-white/95 backdrop-blur-md rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm hover:shadow-md transition-all"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                        <PhoneOff size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-mono font-bold text-sm text-stone-900">{item.phone}</h4>
                          {item.name && (
                            <span className="text-xs font-semibold text-stone-700">({item.name})</span>
                          )}
                        </div>
                        {item.reason && (
                          <p className="text-xs text-stone-500 mt-0.5">{item.reason}</p>
                        )}
                      </div>
                    </div>

                    <button 
                      onClick={() => handleRemoveBlockedCustomer(item.id || item.cleanPhone)}
                      className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all w-full sm:w-auto justify-center"
                    >
                      <UserCheck size={14} className="text-green-600" />
                      Desbloquear
                    </button>
                  </div>
                ))}

                {blockedCustomers.length === 0 && (
                  <div className="py-16 text-center bg-white/50 rounded-3xl border-2 border-dashed border-stone-200">
                    <div className="w-12 h-12 bg-green-50 text-green-600 rounded-full flex items-center justify-center mx-auto mb-3">
                      <UserCheck size={24} />
                    </div>
                    <h4 className="text-sm font-serif font-bold text-stone-700">Nenhum número bloqueado</h4>
                    <p className="text-xs text-stone-400 mt-1">Todos os clientes podem realizar agendamentos normalmente.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'customers' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="text-3xl font-serif font-bold">Clientes</h2>
              <button 
                onClick={() => setShowBirthdaysOnly(!showBirthdaysOnly)} 
                className={cn(
                  "px-4 py-2 rounded-xl font-bold text-sm w-full sm:w-auto flex items-center justify-center gap-2", 
                  showBirthdaysOnly ? "bg-pink-500 text-white" : "bg-white border text-black"
                )}
              >
                <Cake size={16} /> Aniversariantes
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-grow relative">
                <input 
                  type="text" 
                  placeholder="Buscar cliente..." 
                  className="w-full p-3 pl-10 rounded-xl border" 
                  value={customerSearch} 
                  onChange={e => setCustomerSearch(e.target.value)} 
                />
                <Users size={18} className="absolute left-3 top-3.5 opacity-30" />
              </div>
              <div className="flex bg-white rounded-xl border p-1 overflow-x-auto gap-1">
                {(['all'] as const).map(dept => (
                  <button 
                    key={dept} 
                    onClick={() => setCustomerDeptFilter(dept)} 
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap uppercase tracking-wider",
                      customerDeptFilter === dept ? "bg-black text-white" : "hover:bg-gray-100"
                    )}
                  >
                    {dept === 'all' ? 'Todos Clientes' : ''}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {uniqueCustomers.filter(c => {
                const matchesSearch = c.name.toLowerCase().includes(customerSearch.toLowerCase()) || (c.phone && c.phone.includes(customerSearch));
                const matchesBirthday = showBirthdaysOnly ? isBirthdayThisWeek(c.birthday, c.orderLanguage) : true;
                const matchesDept = customerDeptFilter === 'all' || c.departments.has(customerDeptFilter);
                return matchesSearch && matchesBirthday && matchesDept;
              }).map((customer, idx) => {
                const customerId = customer.phone || customer.email || customer.name;
                const isExpanded = expandedCustomers.includes(customerId);
                const waNumber = (customer.phone || '').replace(/\D/g, '');
                
                return (
                  <div 
                    key={idx} 
                    className="glass rounded-2xl overflow-hidden border border-white/20 transition-all hover:bg-white/50"
                  >
                    <div 
                      className="p-4 flex items-center justify-between cursor-pointer"
                      onClick={() => setExpandedCustomers(prev => isExpanded ? prev.filter(id => id !== customerId) : [...prev, customerId])}
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-black/5 flex items-center justify-center text-lg font-bold">
                          {customer.name.charAt(0)}
                        </div>
                        <div>
                          <h3 className="font-bold text-sm">{customer.name}</h3>
                          <div className="flex items-center gap-2 h-5 mt-0.5">
                            {customer.phone ? (
                              <>
                                <p className="text-xs opacity-60">{customer.phone}</p>
                                <a 
                                  href={`https://wa.me/${waNumber}`} 
                                  target="_blank" 
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-green-600 hover:scale-110 transition-transform inline-flex items-center"
                                >
                                  <MessageCircle size={14} fill="currentColor" className="text-white bg-green-500 rounded-full p-0.5" />
                                </a>
                              </>
                            ) : (
                              <p className="text-xs opacity-30 italic">Sem telefone</p>
                            )}
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-4">
                        <div className="hidden sm:block text-[10px] bg-black/5 px-2 py-1 rounded-full font-bold opacity-60">
                          {customer.totalOrders} PEDIDOS
                        </div>
                        {isExpanded ? <ChevronUp size={18} className="opacity-40" /> : <ChevronDown size={18} className="opacity-40" />}
                      </div>
                    </div>
                    
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div 
                          initial={{ height: 0, opacity: 0 }} 
                          animate={{ height: 'auto', opacity: 1 }} 
                          exit={{ height: 0, opacity: 0 }}
                          className="px-4 pb-4 border-t border-black/5 pt-4 space-y-4"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="space-y-1">
                              <p className="font-bold opacity-40 uppercase text-[10px]">E-mail</p>
                              <p>{customer.email || 'Não informado'}</p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold opacity-40 uppercase text-[10px]">Instagram</p>
                              <p>{customer.instagram ? `@${customer.instagram}` : 'Não informado'}</p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold opacity-40 uppercase text-[10px]">Aniversário</p>
                              <p className="flex items-center gap-1 text-pink-600 font-bold">
                                <Cake size={12} /> {customer.birthday || 'Não informado'}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold opacity-40 uppercase text-[10px]">Endereço</p>
                              <p>{customer.address || 'Não informado'}</p>
                            </div>
                          </div>
                          
                          <div className="flex gap-2 justify-end pt-2">
                            <button 
                              onClick={() => { setIsEditingCustomer(customer); setEditCustomerForm(customer); }} 
                              className="px-4 py-2 bg-blue-50 text-blue-600 rounded-xl text-[10px] font-bold flex items-center gap-2"
                            >
                              <Edit2 size={14} /> EDITAR
                            </button>
                            <button 
                              onClick={() => { setConfirmModal({ isOpen: true, title: 'Excluir Cliente', message: `Excluir ${customer.name} e seus pedidos?`, onConfirm: () => deleteCustomer(customer) }); }} 
                              className="px-4 py-2 bg-red-50 text-red-600 rounded-xl text-[10px] font-bold flex items-center gap-2"
                            >
                              <Trash2 size={14} /> EXCLUIR
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-3xl font-serif font-bold">Agendamentos</h2>
                <p className="text-xs text-stone-500 font-medium mt-0.5">Visão diária e controle completo da sua agenda de atendimentos.</p>
              </div>
              <button 
                onClick={() => {
                  setEditOrderForm({
                    customerName: '',
                    phone: '',
                    email: '',
                    instagram: '',
                    birthday: '',
                    observation: '',
                    items: [],
                    total: 0,
                    status: 'pending',
                    appointmentDate: new Date().toISOString().split('T')[0],
                    appointmentTime: '',
                    department: 'hair'
                  } as any);
                  setIsEditingOrder('new' as any);
                }}
                className="px-6 py-3 rounded-xl text-white font-bold shadow-lg flex items-center justify-center gap-2 hover:opacity-95 transition-all"
                style={{ backgroundColor: settings.primaryColor }}
              >
                <Plus size={20} /> Novo Agendamento
              </button>
            </div>

            {/* Daily Calendar Component (Imagem 2) */}
            <DayCalendar 
              orders={orders.filter(o => !(o as any).isWaitlist)}
              settings={settings}
              onSelectOrder={(order) => {
                setIsEditingOrder(order);
                setEditOrderForm(order);
              }}
              onNewAppointment={(date, time) => {
                setEditOrderForm({
                  customerName: '',
                  phone: '',
                  email: '',
                  instagram: '',
                  birthday: '',
                  observation: '',
                  items: [],
                  total: 0,
                  status: 'pending',
                  appointmentDate: date,
                  pickupDate: date,
                  appointmentTime: time,
                  department: 'hair',
                  orderLanguage: settings.language || 'pt'
                } as any);
                setIsEditingOrder('new' as any);
              }}
            />
            
            {!reminderMode && !deptLoggedIn.hair && !deptLoggedIn.makeup && !deptLoggedIn.nails && !orderDeptToLogin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-4xl">
                <button 
                  onClick={() => setReminderMode('today')}
                  className="glass p-6 rounded-2xl flex items-center justify-between hover:scale-[1.02] transition-all border-l-4 group"
                  style={{ borderLeftColor: settings.primaryColor }}
                >
                  <div className="flex items-center gap-4">
                    <div 
                      className="p-4 rounded-2xl transition-colors bg-white/50 border shadow-sm group-hover:bg-white"
                      style={{ color: settings.primaryColor }}
                    >
                      <MessageCircle size={24} />
                    </div>
                    <div className="text-left">
                      <span className="font-bold block text-lg">Lembretes de Hoje</span>
                      <span className="text-[10px] opacity-40 uppercase font-extrabold tracking-widest">Confirmar quem vem agora</span>
                    </div>
                  </div>
                  <ChevronRight size={20} className="opacity-20 group-hover:opacity-40 transition-opacity" />
                </button>

                <button 
                  onClick={() => setReminderMode('48h')}
                  className="glass p-6 rounded-2xl flex items-center justify-between hover:scale-[1.02] transition-all border-l-4 group"
                  style={{ borderLeftColor: settings.primaryColor }}
                >
                  <div className="flex items-center gap-4">
                    <div 
                      className="p-4 rounded-2xl transition-colors bg-white/50 border shadow-sm group-hover:bg-white"
                      style={{ color: settings.primaryColor }}
                    >
                      <Calendar size={24} />
                    </div>
                    <div className="text-left">
                      <span className="font-bold block text-lg">Lembretes de 48h</span>
                      <span className="text-[10px] opacity-40 uppercase font-extrabold tracking-widest">Confirmar daqui a 2 dias</span>
                    </div>
                  </div>
                  <ChevronRight size={20} className="opacity-20 group-hover:opacity-40 transition-opacity" />
                </button>
              </div>
            )}

            {reminderMode && (
              <div className="space-y-6">
                <div className="flex items-center justify-between bg-white/40 p-4 rounded-2xl border border-white/20">
                  <div>
                    <h3 className="text-xl font-bold font-serif flex items-center gap-2">
                       {reminderMode === 'today' ? <MessageCircle size={20} className="text-blue-500" /> : <Calendar size={20} className="text-purple-500" />}
                       {reminderMode === 'today' 
                         ? `Lembretes para Hoje (${new Date().toLocaleDateString('pt-BR')})` 
                         : `Lembretes para daqui a 48h (${(() => {
                             const d = new Date();
                             d.setDate(d.getDate() + 2);
                             return d.toLocaleDateString('pt-BR');
                           })()})`
                       }
                    </h3>
                    <p className="text-[10px] opacity-50 font-bold uppercase tracking-tighter">Clique no botão para abrir o WhatsApp e enviar a confirmação</p>
                  </div>
                  <button 
                    onClick={() => setReminderMode(null)}
                    className="flex items-center gap-2 text-xs font-bold bg-white text-black px-4 py-2 rounded-xl shadow-sm hover:shadow-md transition-all border"
                  >
                    <ArrowLeft size={16} /> VOLTAR
                  </button>
                </div>
                
                <div className="space-y-4">
                  {reminderOrders.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {reminderOrders.map(order => (
                        <div key={order.id} className="glass p-6 rounded-3xl flex flex-col justify-between border-2 border-white/50 shadow-lg hover:bg-white/60 transition-all">
                          <div>
                            <div className="flex justify-between items-start mb-4">
                              <div>
                                <h4 className="font-bold text-xl">{order.customerName}</h4>
                                <p className="text-xs opacity-50 font-mono">{order.phone}</p>
                              </div>
                              <div className="px-3 py-1 bg-white/50 rounded-lg text-[10px] font-black uppercase tracking-widest border border-white/40">
                                {order.items[0]?.appointmentTime || order.appointmentTime}
                              </div>
                            </div>
                            
                            <div className="space-y-2 mb-6">
                               {order.items.map((item, idx) => (
                                 <div key={idx} className="flex items-center gap-2 text-xs bg-black/5 p-2 rounded-lg">
                                   <Sparkles size={12} className="shrink-0 opacity-40 lowercase" />
                                   <span className="font-medium">{item.title}</span>
                                   <span className="ml-auto opacity-40 font-bold">{item.appointmentTime || order.appointmentTime}</span>
                                 </div>
                               ))}
                            </div>
                          </div>

                          <a 
                            href={`https://wa.me/${order.phone.replace(/\D/g, '')}?text=${encodeURIComponent(getReminderMessage(order, reminderMode))}`}
                            target="_blank"
                            rel="noreferrer"
                            className="w-full px-6 py-4 bg-green-500 text-white rounded-2xl text-sm font-black flex items-center justify-center gap-3 hover:bg-green-600 transition-all shadow-lg hover:shadow-green-200"
                          >
                            <MessageCircle size={20} fill="currentColor" /> ENVIAR LEMBRETE
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-24 text-center bg-white/10 rounded-3xl border-2 border-dashed border-black/5">
                      <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <History size={32} className="text-gray-300" />
                      </div>
                      <p className="text-lg font-serif font-bold opacity-40">Nenhum agendamento encontrado</p>
                      <p className="text-xs opacity-30 mt-1">Não há clientes agendados para este período.</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-8">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-black text-white rounded-xl">
                    <Scissors size={24} />
                  </div>
                  <h3 className="text-xl font-serif font-bold uppercase tracking-tighter">
                    Cabelo
                  </h3>
                </div>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 w-full lg:w-auto">
                  <div className="flex bg-white rounded-xl border p-1 w-full sm:w-auto overflow-x-auto">
                    <button onClick={() => { setReminderMode(null); setStatusFilter('pending'); }} className={cn("flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap", statusFilter === 'pending' && !reminderMode ? "bg-black text-white" : "hover:bg-gray-100 text-black")}>Pendentes</button>
                    <button onClick={() => { setReminderMode('today'); setStatusFilter('pending'); }} className={cn("flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap", reminderMode === 'today' ? "bg-blue-500 text-white" : "hover:bg-blue-50 text-blue-600")}>Lembrete Hoje</button>
                    <button onClick={() => { setReminderMode('48h'); setStatusFilter('pending'); }} className={cn("flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap", reminderMode === '48h' ? "bg-purple-500 text-white" : "hover:bg-purple-50 text-purple-600")}>Lembrete 48h</button>
                    <button onClick={() => { setReminderMode(null); setStatusFilter('completed'); }} className={cn("flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap", statusFilter === 'completed' ? "bg-black text-white" : "hover:bg-gray-100 text-black")}>Finalizados</button>
                    <button onClick={() => { setReminderMode(null); setStatusFilter('all'); }} className={cn("flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap", statusFilter === 'all' ? "bg-black text-white" : "hover:bg-gray-100 text-black")}>Todos</button>
                  </div>
                </div>
              </div>
              
              <div className="space-y-4">
                {filteredOrders.filter(o => o.items.some(i => i.department === 'hair') || (!o.items.length && o.department === 'hair')).map(order => (
                  <div key={order.id} className="glass p-6 rounded-2xl space-y-4 border border-white/20">
                      <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="text-xl font-bold">{order.customerName}</h3>
                            {isBirthdayThisWeek(order.birthday, order.orderLanguage) && <span className="bg-pink-100 text-pink-600 text-[10px] px-2 py-0.5 rounded-full font-bold">Aniversariante!</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm opacity-60 font-mono italic">{order.phone}</p>
                            <a 
                              href={`https://wa.me/${order.phone.replace(/\D/g, '')}`} 
                              target="_blank" 
                              rel="noreferrer"
                              className="text-green-600 hover:scale-110 transition-transform"
                            >
                              <MessageCircle size={14} fill="currentColor" className="text-white bg-green-500 rounded-full p-0.5" />
                            </a>
                          </div>
                          <p className="text-xs font-bold uppercase tracking-tighter" style={{ color: settings.primaryColor }}>{formatDateAmerican(order.appointmentDate || order.pickupDate)} {order.appointmentTime || ''}</p>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                          <div className="grid grid-cols-2 sm:flex gap-2">
                            <button 
                              onClick={() => {
                                setIsOpeningGap(order);
                                setGapInput({ start: '', end: '' });
                              }}
                              className="px-3 py-2 bg-white border rounded-xl text-xs font-bold text-black flex items-center justify-center gap-2 hover:bg-gray-50"
                            >
                              <Calendar size={14} /> Abrir Vaga
                            </button>
                            {order.status === 'pending' && (
                              <button onClick={() => setIsAttendingOrder(order)} className="px-4 py-2 bg-black text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:bg-black/80 transition-all font-sans">
                                FINALIZAR ATENDIMENTO
                              </button>
                            )}
                            {(order.items.length === 0 || order.status === 'pending') && (
                              <a 
                                href={`https://wa.me/${order.phone.replace(/\D/g, '')}?text=${encodeURIComponent(getConfirmationMessage(order))}`} 
                                target="_blank" 
                                rel="noreferrer"
                                className="px-3 py-2 bg-green-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-green-600 transition-all shadow-sm"
                              >
                                <Send size={14} /> Confirmar
                              </a>
                            )}
                          </div>
                          <div className="flex gap-2 justify-center">
                            <button onClick={() => printOrder(order)} className="p-3 bg-white border text-black rounded-xl flex-1 sm:flex-none flex justify-center hover:bg-gray-50"><Printer size={20} /></button>
                            <button onClick={() => { setIsEditingOrder(order); setEditOrderForm(order); }} className="p-3 bg-white border text-blue-600 rounded-xl flex-1 sm:flex-none flex justify-center hover:bg-gray-50"><Edit2 size={20} /></button>
                            <button onClick={() => deleteOrder(order.id)} className="p-3 bg-white border text-red-600 rounded-xl flex-1 sm:flex-none flex justify-center hover:bg-gray-50"><Trash2 size={20} /></button>
                            <button onClick={() => toggleOrder(order.id)} className="p-3 bg-white border text-black rounded-xl flex-1 sm:flex-none flex justify-center hover:bg-gray-50">{expandedOrders.includes(order.id) ? <ChevronUp size={20} /> : <ChevronDown size={20} />}</button>
                          </div>
                        </div>
                      </div>
                      <AnimatePresence>
                        {expandedOrders.includes(order.id) && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="p-4 bg-white/30 rounded-xl space-y-3 overflow-hidden">
                            {order.items.map((item, idx) => (
                              <div key={idx} className="flex justify-between border-b border-black/5 pb-2 text-sm">
                                <div>
                                  <div className="font-bold">{item.quantity}x {item.title}</div>
                                </div>
                                <span className="font-bold font-mono opacity-70">{currencySymbol} {settings.currency === 'USD' ? (item.price * item.quantity).toFixed(2) : (item.price * item.quantity).toFixed(2).replace('.', ',')}</span>
                              </div>
                            ))}
                            <div className="text-right font-black text-xl underline decoration-double">Total: {currencySymbol} {settings.currency === 'USD' ? order.total.toFixed(2) : order.total.toFixed(2).replace('.', ',')}</div>
                            
                            {order.status === 'completed' && (
                              <div className="p-4 bg-green-50 rounded-2xl space-y-2 border border-green-100">
                                <div className="flex justify-between items-center text-sm">
                                  <span className="font-bold text-green-700">Forma de Pagamento:</span>
                                  <span className="font-mono bg-green-200 px-2 py-0.5 rounded text-green-900 border border-green-300">{order.paymentMethod || 'Não informada'}</span>
                                </div>
                                {(order.tip || 0) > 0 && (
                                  <div className="flex justify-between text-sm">
                                    <span className="opacity-70">Gorjeta (+):</span>
                                    <span className="font-bold">{currencySymbol} {settings.currency === 'USD' ? order.tip.toFixed(2) : order.tip.toFixed(2).replace('.', ',')}</span>
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="grid grid-cols-2 gap-4 text-[10px] mt-4 font-bold opacity-40 uppercase">
                              <div>Observações</div>
                            </div>
                            <div className="p-3 bg-white/50 rounded-xl italic text-sm">{order.observation || '-'}</div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  ))}
                  {filteredOrders.filter(o => o.items.some(i => i.department === 'hair') || (!o.items.length && o.department === 'hair')).length === 0 && (
                    <div className="py-20 text-center opacity-40 italic">Nenhum agendamento encontrado para este setor no período selecionado.</div>
                  )}
                </div>
              </div>
          </div>
        )}
      </main>

      <AnimatePresence>
        {isEditingCustomer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <div className="bg-white/98 text-stone-900 border border-stone-200 shadow-2xl p-6 sm:p-8 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-6">
              <div className="flex justify-between items-center">
                <button 
                  onClick={() => setIsEditingCustomer(null)}
                  className="px-4 py-2 bg-black text-white rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-black/80 transition-all"
                >
                  <Users size={14} /> TODOS OS CLIENTES
                </button>
                <button onClick={() => setIsEditingCustomer(null)} className="p-2 hover:bg-black/5 rounded-full"><X size={20} /></button>
              </div>

              <div className="space-y-6">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-black/5 flex items-center justify-center text-2xl font-bold">
                    {editCustomerForm.name?.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-2xl font-bold">{editCustomerForm.name}</h3>
                    <p className="opacity-60">{editCustomerForm.phone}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase opacity-40">Nome</label>
                    <input type="text" className="w-full p-3 rounded-xl border" value={editCustomerForm.name} onChange={e => setEditCustomerForm({...editCustomerForm, name: e.target.value})} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase opacity-40">WhatsApp</label>
                    <input 
                      type="text" 
                      className="w-full p-3 rounded-xl border" 
                      value={editCustomerForm.phone} 
                      onChange={e => {
                        const val = formatPhoneNumber(e.target.value, settings.whatsappCountryCode || '+1');
                        setEditCustomerForm({...editCustomerForm, phone: val});
                      }} 
                      placeholder={settings.whatsappCountryCode === '+1' ? '(000) 000-0000' : '(00) 00000-0000'}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase opacity-40">Instagram</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">@</span>
                      <input type="text" className="w-full p-3 pl-8 rounded-xl border" value={editCustomerForm.instagram || ''} onChange={e => setEditCustomerForm({...editCustomerForm, instagram: e.target.value.replace('@', '')})} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase opacity-40">Aniversário (MM/DD/AAAA)</label>
                    <input 
                      type="text" 
                      className="w-full p-3 rounded-xl border" 
                      placeholder="MM/DD/AAAA"
                      value={editCustomerForm.birthday} 
                      onChange={e => {
                        let val = e.target.value.replace(/\D/g, '');
                        if (val.length > 8) val = val.slice(0, 8);
                        if (val.length > 4) {
                          val = val.slice(0, 2) + '/' + val.slice(2, 4) + '/' + val.slice(4);
                        } else if (val.length > 2) {
                          val = val.slice(0, 2) + '/' + val.slice(2);
                        }
                        setEditCustomerForm({...editCustomerForm, birthday: val});
                      }} 
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] font-bold uppercase opacity-40">Email</label>
                    <input type="text" className="w-full p-3 rounded-xl border" value={editCustomerForm.email || ''} onChange={e => setEditCustomerForm({...editCustomerForm, email: e.target.value})} />
                  </div>
                  <div className="sm:col-span-2 p-4 bg-red-50 rounded-2xl border border-red-100 flex items-center justify-between mt-4">
                    <div>
                      <h4 className="text-sm font-bold text-red-800">Bloquear Cliente</h4>
                      <p className="text-[10px] text-red-600 opacity-80 uppercase font-black">Impedir que este número faça novos agendamentos</p>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setEditCustomerForm({...editCustomerForm, isBlocked: !editCustomerForm.isBlocked})}
                      className={cn(
                        "w-12 h-6 rounded-full transition-all relative",
                        editCustomerForm.isBlocked ? "bg-red-600" : "bg-gray-200"
                      )}
                    >
                      <div className={cn(
                        "absolute top-1 w-4 h-4 rounded-full bg-white transition-all shadow-sm",
                        editCustomerForm.isBlocked ? "right-1" : "left-1"
                      )} />
                    </button>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t">
                  <h4 className="font-bold flex items-center gap-2">
                    <FlaskConical size={18} /> Histórico de Fórmulas e Notas
                  </h4>
                  
                  <div className="bg-black/5 p-4 rounded-2xl space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase opacity-40">Nova Fórmula/Nota</label>
                      <textarea 
                        className="w-full p-3 rounded-xl border bg-white" 
                        rows={3} 
                        placeholder="Ex: Tonalizante 7.1 + 8.13 em partes iguais..."
                        value={newFormula}
                        onChange={e => setNewFormula(e.target.value)}
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase opacity-40">Fotos (Upload)</label>
                      <div className="flex gap-2">
                        <input 
                          type="text" 
                          placeholder="upload de imagem" 
                          className="flex-grow p-2 rounded-xl border bg-white text-xs"
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const val = (e.target as HTMLInputElement).value;
                              if (val) {
                                setFormulaPhotos([...formulaPhotos, val]);
                                (e.target as HTMLInputElement).value = '';
                              }
                            }
                          }}
                        />
                      </div>
                      {formulaPhotos.length > 0 && (
                        <div className="flex gap-2 flex-wrap mt-2">
                          {formulaPhotos.map((photo, i) => (
                            <div key={i} className="relative w-12 h-12 rounded-lg overflow-hidden border">
                              <img src={photo} alt="" className="w-full h-full object-cover" />
                              <button onClick={() => setFormulaPhotos(formulaPhotos.filter((_, idx) => idx !== i))} className="absolute top-0 right-0 bg-red-500 text-white rounded-full p-0.5" type="button"><X size={8} /></button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <button 
                      onClick={async () => {
                        if (!newFormula && formulaPhotos.length === 0) return;
                        const record = customerRecords.find(r => r.phone === editCustomerForm.phone) || ({
                          name: editCustomerForm.name,
                          phone: editCustomerForm.phone,
                          email: editCustomerForm.email,
                          formulas: []
                        } as CustomerRecord);
                        
                        const newEntry = {
                          date: new Date().toISOString(),
                          text: newFormula,
                          photos: formulaPhotos
                        };
                        
                        const updatedFormulas = [newEntry, ...(record.formulas || [])];
                        
                        if (record.id) {
                          await updateDoc(doc(db, 'clientes_historico', record.id), { formulas: updatedFormulas });
                        } else {
                          await addDoc(collection(db, 'clientes_historico'), { ...record, formulas: updatedFormulas });
                        }
                        
                        setNewFormula('');
                        setFormulaPhotos([]);
                        toast.success('Fórmula salva com sucesso!');
                      }}
                      className="w-full py-2 bg-black text-white rounded-xl text-xs font-bold"
                      type="button"
                    >
                      CADASTRAR FÓRMULA / FOTO
                    </button>
                  </div>

                  <div className="space-y-4 mt-4">
                    {customerRecords.find(r => r.phone === editCustomerForm.phone)?.formulas?.map((entry, i) => (
                      <div key={i} className="p-4 bg-white border rounded-2xl shadow-sm space-y-2">
                        <div className="flex justify-between items-center text-[10px] font-bold opacity-40 italic">
                          <span>{new Date(entry.date).toLocaleDateString()}</span>
                        </div>
                        <p className="text-sm border-l-4 pl-3 py-1 opacity-80" style={{ borderColor: settings.primaryColor }}>{entry.text}</p>
                        {entry.photos && entry.photos.length > 0 && (
                          <div className="grid grid-cols-4 gap-2">
                            {entry.photos.map((p, idx) => (
                              <img key={idx} src={p} alt="" className="w-full aspect-square rounded-xl object-cover cursor-pointer hover:opacity-80 transition-all shadow-sm" onClick={() => window.open(p, '_blank')} />
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t">
                  <h4 className="font-bold border-b pb-2 flex items-center gap-2">
                    <History size={18} /> Histórico de Atendimentos
                  </h4>
                  <div className="space-y-3">
                    {orders
                      .filter(o => o.phone === editCustomerForm.phone || o.customerName === editCustomerForm.name)
                      .sort((a, b) => {
                        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(0);
                        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(0);
                        return dateB - dateA;
                      })
                      .map((order, idx) => (
                        <div key={idx} className="p-4 bg-white/50 rounded-2xl border border-white/20 space-y-2">
                          <div className="flex justify-between items-start">
                            <div className="text-xs font-bold opacity-40 uppercase">
                              {order.appointmentDate || order.pickupDate} {order.appointmentTime}
                            </div>
                            <div className={cn(
                              "text-[10px] px-2 py-0.5 rounded-full font-bold uppercase",
                              order.status === 'completed' ? "bg-green-100 text-green-600" : "bg-yellow-100 text-yellow-600"
                            )}>
                              {order.status === 'completed' ? 'Finalizado' : 'Pendente'}
                            </div>
                          </div>
                          <div className="space-y-1">
                            {order.items.map((item, i) => (
                              <div key={i} className="text-sm flex justify-between">
                                <span>{item.quantity}x {item.title}</span>
                                <span className="opacity-60">{currencySymbol} {(item.price * item.quantity).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                          <div className="pt-2 border-t flex justify-between font-bold">
                            <span>Total</span>
                            <span>{currencySymbol} {order.total.toFixed(2)}</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button onClick={updateCustomer} className="flex-1 py-4 rounded-xl text-white font-bold text-lg" style={{ backgroundColor: settings.primaryColor }}>Salvar Alterações</button>
                  <button onClick={() => setIsEditingCustomer(null)} className="flex-1 py-4 rounded-xl bg-gray-100 font-bold text-lg">Fechar</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {isEditingOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <div className="bg-white/98 text-stone-900 border border-stone-200 shadow-2xl p-6 sm:p-8 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-6">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-serif font-bold text-stone-900">
                    {(isEditingOrder as any) === 'new' ? 'Novo Agendamento' : 'Editar Pedido'}
                  </h3>
                  {(isEditingOrder as any) !== 'new' && isBirthdayThisWeek((isEditingOrder as Order).birthday, (isEditingOrder as Order).orderLanguage) && (
                    <span className="bg-pink-100 text-pink-600 text-[10px] px-2.5 py-0.5 rounded-full font-bold">Aniversariante!</span>
                  )}
                </div>
                <button onClick={() => setIsEditingOrder(null)} className="p-2 hover:bg-stone-100 rounded-full"><X size={20} /></button>
              </div>

              {(isEditingOrder as any) !== 'new' && (
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-2xl flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2.5">
                  <div className="grid grid-cols-2 sm:flex items-center gap-2">
                    <button 
                      type="button"
                      onClick={() => {
                        setIsOpeningGap(isEditingOrder as Order);
                        setGapInput({ start: '', end: '' });
                      }}
                      className="px-3 py-2 bg-white border border-stone-300 rounded-xl text-xs font-bold text-black flex items-center justify-center gap-1.5 hover:bg-stone-100 shadow-sm transition-all cursor-pointer"
                    >
                      <Calendar size={14} /> Abrir Vaga
                    </button>
                    {(editOrderForm.status === 'pending' || (isEditingOrder as Order).status === 'pending') && (
                      <button 
                        type="button"
                        onClick={() => {
                          setIsAttendingOrder(isEditingOrder as Order);
                          setIsEditingOrder(null);
                        }} 
                        className="px-3.5 py-2 bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-black/80 transition-all font-sans shadow-sm cursor-pointer"
                      >
                        <CheckCircle2 size={14} /> FINALIZAR ATENDIMENTO
                      </button>
                    )}
                    {((editOrderForm.items || []).length === 0 || editOrderForm.status === 'pending' || (isEditingOrder as Order).status === 'pending') && (
                      <a 
                        href={`https://wa.me/${(editOrderForm.phone || (isEditingOrder as Order).phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(getConfirmationMessage(isEditingOrder as Order))}`} 
                        target="_blank" 
                        rel="noreferrer"
                        className="px-3 py-2 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer col-span-2 sm:col-span-1"
                      >
                        <Send size={14} /> Confirmar
                      </a>
                    )}
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button 
                      type="button"
                      onClick={() => printOrder(isEditingOrder as Order)} 
                      className="p-2.5 bg-white border border-stone-300 text-black rounded-xl hover:bg-stone-100 shadow-sm transition-all cursor-pointer" 
                      title="Imprimir Comanda"
                    >
                      <Printer size={18} />
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        deleteOrder((isEditingOrder as Order).id);
                        setIsEditingOrder(null);
                      }} 
                      className="p-2.5 bg-white border border-red-200 text-red-600 rounded-xl hover:bg-red-50 shadow-sm transition-all cursor-pointer" 
                      title="Excluir Pedido"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              )}
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase opacity-40">Nome do Cliente</label>
                  <input type="text" className="w-full p-3 rounded-xl border" value={editOrderForm.customerName} onChange={e => setEditOrderForm({...editOrderForm, customerName: e.target.value})} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase opacity-40">WhatsApp</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border" 
                    value={editOrderForm.phone} 
                    onChange={e => {
                      const val = formatPhoneNumber(e.target.value, settings.whatsappCountryCode || '+1');
                      setEditOrderForm({...editOrderForm, phone: val});
                    }} 
                    placeholder={settings.whatsappCountryCode === '+1' ? '(000) 000-0000' : '(00) 00000-0000'}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase opacity-40">Instagram</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">@</span>
                    <input type="text" className="w-full p-3 pl-8 rounded-xl border" value={editOrderForm.instagram} onChange={e => setEditOrderForm({...editOrderForm, instagram: e.target.value.replace('@', '')})} />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase opacity-40">Aniversário (MM/DD/AAAA)</label>
                  <input 
                    type="text" 
                    className="w-full p-3 rounded-xl border" 
                    placeholder="MM/DD/AAAA" 
                    value={editOrderForm.birthday} 
                    onChange={e => {
                      let val = e.target.value.replace(/\D/g, '');
                      if (val.length > 8) val = val.slice(0, 8);
                      if (val.length > 4) {
                        val = val.slice(0, 2) + '/' + val.slice(2, 4) + '/' + val.slice(4);
                      } else if (val.length > 2) {
                        val = val.slice(0, 2) + '/' + val.slice(2);
                      }
                      setEditOrderForm({...editOrderForm, birthday: val});
                    }} 
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase opacity-40">E-mail</label>
                  <input type="email" className="w-full p-3 rounded-xl border" value={editOrderForm.email} onChange={e => setEditOrderForm({...editOrderForm, email: e.target.value})} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase opacity-40">Data</label>
                  <input 
                    type="date" 
                    className="w-full p-3 rounded-xl border" 
                    min={new Date().toISOString().split('T')[0]}
                    max={getMaxAppointmentDate()}
                    value={editOrderForm.appointmentDate || editOrderForm.pickupDate} 
                    onChange={e => setEditOrderForm({...editOrderForm, appointmentDate: e.target.value, pickupDate: e.target.value, appointmentTime: ''})} 
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase opacity-40">Horários Disponíveis {editOrderForm.appointmentTime && <span className="text-green-600 font-bold ml-2">({editOrderForm.appointmentTime})</span>}</label>
                  {!editOrderForm.appointmentDate ? (
                    <div className="p-4 bg-gray-50 rounded-xl text-center text-xs opacity-60 font-sans">Selecione uma data para ver os horários</div>
                  ) : (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 mt-2">
                      {(() => {
                        const dateStr = editOrderForm.appointmentDate;
                        if (!dateStr) return null;
                        const dayOfWeek = (['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const)[new Date(`${dateStr}T12:00:00`).getDay()];
                        
                        // Check for holidays/blocks
                        const holiday = settings.holidays?.find(h => {
                          const hDate = typeof h === 'string' ? h : h.date;
                          return hDate === dateStr;
                        });
                        
                        if (holiday) {
                          const hDepts = typeof holiday === 'string' ? ['all'] : holiday.departments;
                          if (hDepts.includes('all')) {
                            return <div className="col-span-full text-center p-4 bg-red-50 text-red-600 rounded-xl text-xs font-bold font-sans">Salão Fechado (Bloqueio manual/Feriado)</div>;
                          }
                        }

                        const mainDept = editOrderForm.items?.[0]?.department || 'hair';
                        const scheduleKey = mainDept === 'hair' ? 'hairWorkingHours' : mainDept === 'makeup' ? 'makeupWorkingHours' : mainDept === 'nails' ? 'nailsWorkingHours' : 'workingHours';
                        
                        let daySchedule = (settings as any)[scheduleKey]?.[dayOfWeek];
                        if (!daySchedule && mainDept) {
                          daySchedule = (settings as any).workingHours?.[dayOfWeek];
                        }
                        if (!daySchedule) {
                          daySchedule = { isOpen: true, start: '09:00', end: '18:00' };
                        }

                        if (!daySchedule.isOpen) {
                          return <div className="col-span-full text-center p-4 bg-red-50 text-red-600 rounded-xl text-xs font-bold font-sans">Salão Fechado (Configuração de Horários)</div>;
                        }

                        const slots: string[] = [];
                        let current = new Date(`${dateStr}T${daySchedule.start}:00`);
                        const end = new Date(`${dateStr}T${daySchedule.end}:00`);
                        const orderDuration = editOrderForm.items?.reduce((acc, i) => acc + (i.duration || 0) * i.quantity, 0) || 30;

                        while (current < end) {
                          const timeStr = current.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                          
                          const isOccupied = orders.some(order => {
                            if (order.id === isEditingOrder.id) return false;
                            if (order.appointmentDate !== dateStr || order.status === 'cancelled') return false;
                            const orderStart = new Date(`${dateStr}T${order.appointmentTime}:00`);
                            const orderDur = order.items?.reduce((sum, item) => sum + (item.duration || 0) * item.quantity, 0) || 0;
                            const orderEnd = new Date(orderStart.getTime() + orderDur * 60000);
                            const isInRange = current >= orderStart && current < orderEnd;
                            if (isInRange && order.gapStart && order.gapEnd) {
                              const gapS = new Date(`${dateStr}T${order.gapStart}:00`);
                              const gapE = new Date(`${dateStr}T${order.gapEnd}:00`);
                              if (current >= gapS && current < gapE) return false;
                            }
                            return isInRange;
                          });

                          if (!isOccupied) {
                            const slotEnd = new Date(current.getTime() + orderDuration * 60000);
                            if (slotEnd <= end) {
                              const overlaps = orders.some(order => {
                                if (order.id === isEditingOrder.id) return false;
                                if (order.appointmentDate !== dateStr || order.status === 'cancelled') return false;
                                const oS = new Date(`${dateStr}T${order.appointmentTime}:00`);
                                const oD = order.items?.reduce((sum, i) => sum + (i.duration || 0) * i.quantity, 0) || 0;
                                const oE = new Date(oS.getTime() + oD * 60000);
                                const overlap = (current < oE && slotEnd > oS);
                                if (overlap && order.gapStart && order.gapEnd) {
                                  const gS = new Date(`${dateStr}T${order.gapStart}:00`);
                                  const gE = new Date(`${dateStr}T${order.gapEnd}:00`);
                                  if (current >= gS && slotEnd <= gE) return false;
                                }
                                return overlap;
                              });
                              if (!overlaps) slots.push(timeStr);
                            }
                          }
                          current = new Date(current.getTime() + 30 * 60000);
                        }

                        if (slots.length === 0) return <div className="col-span-full text-center p-4 bg-gray-50 opacity-60 rounded-xl text-xs font-sans">Sem horários disponíveis para esta duração</div>;

                        return slots.map(slot => (
                          <button 
                            key={slot}
                            type="button"
                            onClick={() => setEditOrderForm({ ...editOrderForm, appointmentTime: slot })}
                            className={cn(
                              "p-2 rounded-lg border text-[10px] font-bold transition-all text-black font-sans",
                              editOrderForm.appointmentTime === slot 
                              ? "text-white shadow-md scale-105" 
                              : "hover:bg-gray-100"
                            )}
                            style={editOrderForm.appointmentTime === slot ? { backgroundColor: settings.primaryColor } : {}}
                          >
                            {slot}
                          </button>
                        ));
                      })()}
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase opacity-40">Duração Total (minutos)</label>
                  <div className="w-full p-3 rounded-xl border bg-gray-50 flex items-center gap-2">
                    <Clock size={16} className="opacity-40" />
                    <span className="font-bold">
                      {editOrderForm.items?.reduce((acc, i) => acc + (i.duration || 0) * i.quantity, 0)} min
                    </span>
                  </div>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-bold uppercase opacity-40">Observação</label>
                  <textarea 
                    rows={2} 
                    className="w-full p-3 rounded-xl border" 
                    value={editOrderForm.observation} 
                    onChange={e => setEditOrderForm({...editOrderForm, observation: e.target.value})} 
                  />
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="font-bold border-b pb-2">Serviços</h4>
                {editOrderForm.items?.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center p-3 bg-white/50 rounded-xl border">
                    <div className="flex-1 space-y-1">
                      <div className="font-bold flex items-center gap-2 flex-wrap">
                        <span>{item.title}</span>
                        {item.duration && item.duration > 0 ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200 flex items-center gap-1">
                            <Clock size={11} className="text-stone-500" />
                            {item.duration >= 60 
                              ? `${Math.floor(item.duration / 60)}h${item.duration % 60 ? ` ${item.duration % 60}m` : ''} (${item.duration} min)` 
                              : `${item.duration} min`}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] uppercase font-bold opacity-40 tracking-widest">Preço:</span>
                        <div className="flex items-center gap-1">
                          <span className="text-xs opacity-60">{currencySymbol}</span>
                          <input 
                            type="text" 
                            inputMode="decimal"
                            className="w-20 p-1 border rounded text-xs font-bold outline-none focus:ring-1 ring-black"
                            value={item.price}
                            onChange={(e) => {
                              const val = e.target.value.replace(',', '.');
                              if (val === '' || !isNaN(Number(val))) {
                                const newItems = [...(editOrderForm.items || [])];
                                newItems[idx].price = val === '' ? 0 : parseFloat(val);
                                const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                                setEditOrderForm({ ...editOrderForm, items: newItems, total: newTotal });
                              }
                            }}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => {
                        const newItems = [...(editOrderForm.items || [])];
                        if (newItems[idx].quantity > 1) {
                          newItems[idx].quantity--;
                        } else {
                          newItems.splice(idx, 1);
                        }
                        const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                        setEditOrderForm({ ...editOrderForm, items: newItems, total: newTotal });
                      }} className="w-8 h-8 rounded-full border flex items-center justify-center">-</button>
                      <span className="font-bold">{item.quantity}</span>
                      <button type="button" onClick={() => {
                        const newItems = [...(editOrderForm.items || [])];
                        newItems[idx].quantity++;
                        const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                        setEditOrderForm({ ...editOrderForm, items: newItems, total: newTotal });
                      }} className="w-8 h-8 rounded-full border flex items-center justify-center">+</button>
                    </div>
                  </div>
                ))}
                
                <div className="flex gap-2">
                  <select 
                    className="flex-1 p-3 rounded-xl border bg-white font-medium text-sm"
                    onChange={(e) => {
                      const prod = products.find(p => p.id === e.target.value);
                      if (prod) {
                        const newItems = [...(editOrderForm.items || [])];
                        newItems.push({
                          productId: prod.id,
                          title: prod.title,
                          price: prod.price,
                          duration: prod.duration || 0,
                          department: prod.department,
                          quantity: 1
                        });
                        const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                        setEditOrderForm({ ...editOrderForm, items: newItems, total: newTotal });
                        e.target.value = '';
                      }
                    }}
                  >
                    <option value="">+ Adicionar Serviço</option>
                    {products.map(p => {
                      let durationText = '';
                      if (p.duration && p.duration > 0) {
                        if (p.duration < 60) {
                          durationText = ` • ${p.duration} min`;
                        } else {
                          const h = Math.floor(p.duration / 60);
                          const m = p.duration % 60;
                          durationText = m > 0 ? ` • ${h}h ${m}m (${p.duration} min)` : ` • ${h}h (${p.duration} min)`;
                        }
                      }
                      return (
                        <option key={p.id} value={p.id}>
                          {p.title} ({currencySymbol} {p.price.toFixed(2)}{durationText})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t">
                <div className="flex justify-between items-center text-xl font-bold">
                  <span>Total Final</span>
                  <span>{currencySymbol} {editOrderForm.total?.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex gap-3">
                <button onClick={handleEditOrder} className="flex-1 py-4 rounded-xl text-white font-bold text-lg" style={{ backgroundColor: settings.primaryColor }}>Salvar Alterações</button>
                <button onClick={() => setIsEditingOrder(null)} className="flex-1 py-4 rounded-xl bg-gray-100 font-bold text-lg">Cancelar</button>
              </div>
            </div>
          </div>
        )}

        {confirmModal.isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="glass p-8 rounded-3xl w-full max-w-sm shadow-2xl text-center space-y-6">
              <h3 className="text-xl font-bold">{confirmModal.title}</h3>
              <p className="opacity-60">{confirmModal.message}</p>
              <div className="flex gap-3">
                <button onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))} className="flex-1 py-3 rounded-xl bg-gray-100 font-bold">Cancelar</button>
                <button onClick={confirmModal.onConfirm} className="flex-1 py-3 rounded-xl bg-red-600 text-white font-bold">Excluir</button>
              </div>
            </div>
          </div>
        )}
        {isAttendingOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white p-4 sm:p-8 rounded-3xl w-full max-w-2xl max-h-[95vh] overflow-y-auto space-y-8">
              <div className="flex justify-between items-start gap-4">
                <h3 className="text-xl sm:text-3xl font-serif font-bold break-words" style={{ color: settings.primaryColor }}>Atendimento: {isAttendingOrder.customerName}</h3>
                <button onClick={() => { setIsAttendingOrder(null); setAttendingStep(1); }} className="p-2 hover:bg-black/5 rounded-full shrink-0" style={{ color: settings.primaryColor }}><X size={24} /></button>
              </div>

              {attendingStep === 1 && (
                <div className="space-y-6">
                  <h4 className="text-xl font-bold border-b pb-2" style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '20' }}>Passo 1: Conferir Serviços</h4>
                  <div className="space-y-4">
                    {isAttendingOrder.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-center p-4 bg-white rounded-2xl border" style={{ borderColor: settings.primaryColor + '20' }}>
                        <div className="space-y-1">
                          <div className="font-bold" style={{ color: settings.primaryColor }}>{item.title}</div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] uppercase font-bold opacity-40 tracking-widest" style={{ color: settings.primaryColor }}>Valor Unit.:</span>
                            <div className="flex items-center gap-1">
                              <span className="text-sm opacity-60" style={{ color: settings.primaryColor }}>{currencySymbol}</span>
                              <input 
                                type="text" 
                                inputMode="decimal"
                                className="w-24 p-1 border rounded text-sm font-bold outline-none focus:ring-1"
                                style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '40', '--tw-ring-color': settings.primaryColor } as any}
                                value={item.price}
                                onChange={(e) => {
                                  const val = e.target.value.replace(',', '.');
                                  if (val === '' || !isNaN(Number(val))) {
                                    const newItems = [...isAttendingOrder.items];
                                    newItems[idx].price = val === '' ? 0 : parseFloat(val);
                                    const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                                    setIsAttendingOrder({ ...isAttendingOrder, items: newItems, total: newTotal });
                                  }
                                }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <button onClick={() => {
                            const newItems = [...isAttendingOrder.items];
                            if (newItems[idx].quantity > 1) {
                              newItems[idx].quantity--;
                              const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                              setIsAttendingOrder({ ...isAttendingOrder, items: newItems, total: newTotal });
                            } else {
                              newItems.splice(idx, 1);
                              const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                              setIsAttendingOrder({ ...isAttendingOrder, items: newItems, total: newTotal });
                            }
                          }} className="w-8 h-8 rounded-full border flex items-center justify-center" style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '40' }}>-</button>
                          <span className="font-bold" style={{ color: settings.primaryColor }}>{item.quantity}</span>
                          <button onClick={() => {
                            const newItems = [...isAttendingOrder.items];
                            newItems[idx].quantity++;
                            const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                            setIsAttendingOrder({ ...isAttendingOrder, items: newItems, total: newTotal });
                          }} className="w-8 h-8 rounded-full border flex items-center justify-center" style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '40' }}>+</button>
                        </div>
                      </div>
                    ))}

                    <div className="p-4 border-2 border-dashed rounded-2xl space-y-2" style={{ borderColor: settings.primaryColor + '20' }}>
                      <label className="text-[10px] font-bold uppercase opacity-40 tracking-[0.2em]" style={{ color: settings.primaryColor }}>+ Adicionar mais serviços neste atendimento</label>
                      <select 
                        className="w-full p-3 rounded-xl border bg-white outline-none"
                        style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '20' }}
                        onChange={(e) => {
                          const prod = products.find(p => p.id === e.target.value);
                          if (prod) {
                            const newItems = [...isAttendingOrder.items];
                            newItems.push({
                              productId: prod.id,
                              title: prod.title,
                              price: prod.price,
                              quantity: 1,
                              department: prod.department
                            });
                            const newTotal = newItems.reduce((acc, i) => acc + (i.price * i.quantity), 0);
                            setIsAttendingOrder({ ...isAttendingOrder, items: newItems, total: newTotal });
                            e.target.value = '';
                          }
                        }}
                      >
                        <option value="">Buscar Serviço...</option>
                        {products.map(p => <option key={p.id} value={p.id}>{p.title} ({currencySymbol} {p.price.toFixed(2)})</option>)}
                      </select>
                    </div>

                    <div className="pt-6 border-t space-y-2" style={{ borderColor: settings.primaryColor + '20' }}>
                      <div className="flex justify-between text-lg" style={{ color: settings.primaryColor }}>
                        <span>Subtotal</span>
                        <span>{currencySymbol} {isAttendingOrder.total.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-2xl font-bold pt-2" style={{ color: settings.primaryColor }}>
                        <span>Valor Total</span>
                        <span>{currencySymbol} {isAttendingOrder.total.toFixed(2)}</span>
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        const isUSA = settings.whatsappCountryCode === '+1' && settings.currency === 'USD';
                        setAttendingStep(isUSA ? 2 : 3);
                      }} 
                      className="w-full py-4 rounded-2xl text-white font-bold text-lg shadow-xl"
                      style={{ backgroundColor: settings.primaryColor }}
                    >
                      CONFIRMAR SERVIÇOS (OK)
                    </button>
                  </div>
                </div>
              )}

              {attendingStep === 2 && (
                <div className="space-y-6">
                  <h4 className="text-xl font-bold border-b pb-2" style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '20' }}>Passo 2: Gorjeta</h4>
                  <div className="space-y-6">
                    <p className="text-center text-lg opacity-60" style={{ color: settings.primaryColor }}>Gostaria de adicionar uma gorjeta?</p>
                    <div className="max-w-xs mx-auto space-y-2">
                      <label className="text-xs font-bold uppercase opacity-60" style={{ color: settings.primaryColor }}>Tip / Gorjeta</label>
                      <div className="flex items-center gap-2 border-b-2 pb-2" style={{ borderColor: settings.primaryColor }}>
                        <span className="text-2xl font-bold" style={{ color: settings.primaryColor }}>{currencySymbol}</span>
                        <input 
                          type="text" 
                          inputMode="decimal"
                          className="w-full bg-transparent text-3xl font-bold outline-none" 
                          style={{ color: settings.primaryColor }}
                          value={isAttendingOrder.tip === 0 ? '' : isAttendingOrder.tip} 
                          onChange={e => {
                            const val = e.target.value.replace(',', '.');
                            if (val === '' || !isNaN(Number(val))) {
                              setIsAttendingOrder({...isAttendingOrder, tip: val === '' ? 0 : parseFloat(val)});
                            }
                          }} 
                          placeholder="0.00" 
                        />
                      </div>
                    </div>
                    <div className="pt-6 border-t flex justify-between text-3xl font-bold" style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '20' }}>
                      <span>Valor Total Pago</span>
                      <span>{currencySymbol} {(isAttendingOrder.total + (isAttendingOrder.tip || 0) - (isAttendingOrder.discount || 0)).toFixed(2)}</span>
                    </div>
                    <div className="flex gap-4">
                      <button onClick={() => setAttendingStep(1)} className="flex-1 py-4 rounded-2xl font-bold text-lg border" style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '20' }}>VOLTAR</button>
                      <button 
                        onClick={() => setAttendingStep(3)} 
                        disabled={isAttendingOrder.tip === undefined}
                        className="flex-1 py-4 rounded-2xl text-white font-bold text-lg shadow-xl disabled:opacity-50"
                        style={{ backgroundColor: settings.primaryColor }}
                      >
                        PRÓXIMO
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {attendingStep === 3 && (
                <div className="space-y-6">
                  <h4 className="text-xl font-bold border-b pb-2" style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '20' }}>Passo 3: Forma de Pagamento</h4>
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      {(() => {
                        const methods = ['CASH', 'CREDIT CARD', 'ZELLE'];
                        return methods.map(method => (
                          <button 
                            key={method} 
                            onClick={() => setIsAttendingOrder({...isAttendingOrder, paymentMethod: method})} 
                            className={cn(
                              "p-6 rounded-2xl border-2 font-bold text-lg transition-all", 
                              isAttendingOrder.paymentMethod === method ? "text-white" : "hover:scale-105"
                            )}
                            style={{ 
                              backgroundColor: isAttendingOrder.paymentMethod === method ? settings.primaryColor : 'transparent',
                              borderColor: settings.primaryColor + (isAttendingOrder.paymentMethod === method ? '' : '20'),
                              color: isAttendingOrder.paymentMethod === method ? '#ffffff' : settings.primaryColor
                            }}
                          >
                            {method}
                          </button>
                        ));
                      })()}
                    </div>

                    {isAttendingOrder.paymentMethod === 'ZELLE' && settings.zelleQR && (
                      <div className="p-6 bg-white rounded-3xl border flex flex-col items-center gap-4" style={{ borderColor: settings.primaryColor + '20' }}>
                        <h5 className="font-bold uppercase text-xs opacity-60" style={{ color: settings.primaryColor }}>QR Code {isAttendingOrder.paymentMethod}</h5>
                        <img src={settings.zelleQR} className="w-48 h-48 object-contain" />
                      </div>
                    )}

                    <div className="flex gap-4">
                      <button 
                        onClick={() => {
                          const isUSA = settings.whatsappCountryCode === '+1' && settings.currency === 'USD';
                          setAttendingStep(isUSA ? 2 : 1);
                        }} 
                        className="flex-1 py-4 rounded-2xl font-bold text-lg border"
                        style={{ color: settings.primaryColor, borderColor: settings.primaryColor + '20' }}
                      >
                        VOLTAR
                      </button>
                      <button 
                        onClick={async () => {
                          try {
                            const { id, ...dataToUpdate } = isAttendingOrder;
                            const finalTotal = isAttendingOrder.total + (isAttendingOrder.tip || 0) - (isAttendingOrder.discount || 0);
                            await updateDoc(doc(db, 'pedidos', id), {
                              ...dataToUpdate,
                              status: 'completed',
                              total: finalTotal
                            });
                            
                            // Send WhatsApp
                            const lang = isAttendingOrder.orderLanguage || settings.language || 'pt';
                            const msgs = {
                              pt: {
                                title: 'RESUMO DO ATENDIMENTO',
                                hello: 'Olá',
                                summary: 'Resumo do seu atendimento:',
                                subtotal: 'Subtotal',
                                tip: 'Tip / Gorjeta',
                                discount: 'Desconto',
                                total: 'Total Pago',
                                method: 'Forma de Pagamento',
                                thanks: `_Obrigado pela sua visita ao ${settings.brandName || 'Aline Chaves'}! 🌸_\n_Te vejo no próximo atendimento!_ `
                              },
                              en: {
                                title: 'APPOINTMENT SUMMARY',
                                hello: 'Hello',
                                summary: 'Summary of your appointment:',
                                subtotal: 'Subtotal',
                                tip: 'Tip / Gratuity',
                                discount: 'Discount',
                                total: 'Total Paid',
                                method: 'Payment Method',
                                thanks: `_Thank you for visiting ${settings.brandName || 'Aline Chaves'}! 🌸_\n_See you at your next appointment!_ `
                              },
                              es: {
                                title: 'RESUMEN DE LA CITA',
                                hello: 'Hola',
                                summary: 'Resumen de tu cita:',
                                subtotal: 'Subtotal',
                                tip: 'Propina',
                                discount: 'Descuento',
                                total: 'Total Pagado',
                                method: 'Forma de Pagamento',
                                thanks: `_¡Gracias por visitar ${settings.brandName || 'Aline Chaves'}! 🌸_\n_Nos vemos en su próxima cita!_ `
                              }
                            };
                            const m = msgs[lang as keyof typeof msgs] || msgs.pt;
                            
                            const thanksMessage = settings.whatsappPostAtendimentoMessage || m.thanks;

                            const message = `${m.hello} *${isAttendingOrder.customerName}*\n` +
                              `${m.summary}\n` +
                              isAttendingOrder.items.map(i => `• ${i.title} : ${currencySymbol} ${(i.price * i.quantity).toFixed(2)}`).join('\n') +
                              (isAttendingOrder.tip ? `\n*${m.tip}:* ${currencySymbol} ${isAttendingOrder.tip.toFixed(2)}` : '') +
                              (isAttendingOrder.discount ? `\n*${m.discount}:* -${currencySymbol} ${isAttendingOrder.discount.toFixed(2)}` : '') +
                              `\n*${m.total}: ${currencySymbol} ${finalTotal.toFixed(2)}*` +
                              `\n\n${thanksMessage}`;
                            
                            const countryCode = settings.whatsappCountryCode?.replace(/\D/g, '') || '55';
                            let whatsappNumber = isAttendingOrder.phone.replace(/\D/g, '');
                            
                            const url = `https://wa.me/${whatsappNumber.startsWith(countryCode) ? '' : countryCode}${whatsappNumber}?text=${encodeURIComponent(message)}`;
                            window.open(url, '_blank');
                            
                            setIsAttendingOrder(null);
                            setAttendingStep(1);
                            setShowGiftVoucher(false);
                            toast.success('Atendimento finalizado com sucesso!');
                          } catch (err) {
                            toast.error('Erro ao finalizar atendimento.');
                          }
                        }} 
                        disabled={!isAttendingOrder.paymentMethod} 
                        className="flex-[2] py-4 rounded-2xl text-white font-bold text-lg shadow-xl disabled:opacity-50"
                        style={{ backgroundColor: settings.primaryColor }}
                      >
                        FINALIZAR ATENDIMENTO
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        {/* Modal Abrir Vaga */}
        {isOpeningGap && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Calendar size={20} style={{ color: settings.primaryColor }} />
                  Abrir Vaga Extras
                </h3>
                <button onClick={() => setIsOpeningGap(null)} className="p-2 hover:bg-gray-100 rounded-full">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold opacity-60 uppercase">Início do Intervalo</label>
                  <input 
                    type="time" 
                    className="w-full p-3 rounded-xl border-2 border-gray-100 focus:border-[#865d39] outline-none transition-all"
                    value={gapInput.start}
                    onChange={e => setGapInput({...gapInput, start: e.target.value})}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold opacity-60 uppercase">Fim do Intervalo</label>
                  <input 
                    type="time" 
                    className="w-full p-3 rounded-xl border-2 border-gray-100 focus:border-[#865d39] outline-none transition-all"
                    value={gapInput.end}
                    onChange={e => setGapInput({...gapInput, end: e.target.value})}
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={() => setIsOpeningGap(null)}
                  className="flex-1 py-3 rounded-xl font-bold border-2 border-gray-100 hover:bg-gray-50 transition-all"
                >
                  Cancelar
                </button>
                <button 
                  onClick={async () => {
                    if (gapInput.start && gapInput.end) {
                      await updateDoc(doc(db, 'pedidos', isOpeningGap.id), { 
                        gapStart: gapInput.start, 
                        gapEnd: gapInput.end 
                      });
                      toast.success('Intervalo aberto com sucesso!');
                      setIsOpeningGap(null);
                    } else {
                      toast.error('Preencha os dois horários');
                    }
                  }}
                  className="flex-[2] py-3 rounded-xl font-bold text-white shadow-lg active:scale-95 transition-all"
                  style={{ backgroundColor: settings?.primaryColor || '#865d39' }}
                >
                  Confirmar Vaga
                </button>
              </div>
            </motion.div>
          </div>
        )}

      </AnimatePresence>
    </div>
  );
}
