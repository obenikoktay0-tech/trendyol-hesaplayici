import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, TrendingUp, TrendingDown, Calculator, Package, AlertCircle, ChevronDown, ChevronRight, Layers, AlertTriangle, FilterX, Search, EyeOff, Pencil, Check, Link, Loader2, Camera, Download, Upload } from 'lucide-react';

// Firebase (Bulut Depolama) Kurulumu
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, doc, setDoc, deleteDoc } from 'firebase/firestore';

const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch(e) { console.error("Bulut servisi başlatılamadı:", e); }

const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState([]);
  
  const [filterMode, setFilterMode] = useState('all'); 
  const [searchTerm, setSearchTerm] = useState('');
  
  // Resim URL ekleme menüsü için state
  const [editingImageId, setEditingImageId] = useState(null);
  const [tempImageUrl, setTempImageUrl] = useState('');

  // 1. ADIM: Güvenli Giriş ve Bulut Bağlantısı
  useEffect(() => {
    if (!auth) { setLoading(false); return; }
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch(e) { 
        console.error("Giriş hatası:", e); 
        setLoading(false); 
      }
    };
    initAuth();
    
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 2. ADIM: Verileri Buluttan Canlı Olarak Çekme
  useEffect(() => {
    if (!user || !db) return;
    const productsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'products');
    
    const unsubscribe = onSnapshot(productsRef, (snapshot) => {
      const fetchedProducts = snapshot.docs.map(d => ({ id: Number(d.id), ...d.data() }));
      fetchedProducts.forEach(p => { if(!p.subItems) p.subItems = []; });
      setProducts(fetchedProducts);
      setLoading(false);
    }, (error) => {
      console.error("Veri çekme hatası:", error);
      setLoading(false);
    });
    
    return () => unsubscribe();
  }, [user]);

  // Buluta Kaydetme Yardımcı Fonksiyonu
  const saveProductToCloud = async (productData) => {
    if (!user || !db) return;
    try {
      const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'products', productData.id.toString());
      await setDoc(docRef, productData);
    } catch(e) { console.error("Kayıt hatası:", e); }
  };

  // Buluttan Silme Yardımcı Fonksiyonu
  const removeProductFromCloud = async (id) => {
    if (!user || !db) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'products', id.toString()));
    } catch(e) { console.error("Silme hatası:", e); }
  };

  const addProduct = () => {
    const newId = Date.now(); // Benzersiz ID oluştur
    
    // Otomatik olarak bugünün tarihini al (GG.AA.YYYY formatında)
    const today = new Date();
    const formattedDate = `${today.getDate().toString().padStart(2, '0')}.${(today.getMonth() + 1).toString().padStart(2, '0')}.${today.getFullYear()}`;

    const newProduct = { 
      id: newId, 
      image: null,
      stockCode: '',
      name: '', 
      sellPrice: 0, 
      buyPrice: 0, 
      supplier: '',
      stock: 0,
      commissionRate: 15, 
      shippingCost: 40,   
      extraCost: 0,
      isExpanded: false,
      isPassive: false,
      isEditing: true,
      creationDate: formattedDate, // Yüklenme Tarihi
      subItems: []
    };
    saveProductToCloud(newProduct);
    
    if (filterMode !== 'all') setFilterMode('all');
    if (searchTerm !== '') setSearchTerm('');
  };

  const removeProduct = (id) => {
    removeProductFromCloud(id);
  };

  const updateProduct = (id, field, value) => {
    const product = products.find(p => p.id === id);
    if(!product) return;
    const finalValue = (field === 'name' || field === 'supplier' || field === 'image' || field === 'stockCode' || typeof value === 'boolean') ? value : Number(value);
    const updatedProduct = { ...product, [field]: finalValue };
    saveProductToCloud(updatedProduct);
  };

  const toggleExpand = (id) => {
    const product = products.find(p => p.id === id);
    if(product) updateProduct(id, 'isExpanded', !product.isExpanded);
  };

  const addSubItem = (productId) => {
    const product = products.find(p => p.id === productId);
    if(!product) return;
    const newSubId = Date.now(); 
    const updatedProduct = {
      ...product,
      isExpanded: true, 
      subItems: [...product.subItems, { id: newSubId, stockCode: '', name: '', buyPrice: 0, supplier: '', stock: 0 }]
    };
    saveProductToCloud(updatedProduct);
  };

  const updateSubItem = (productId, subId, field, value) => {
    const product = products.find(p => p.id === productId);
    if(!product) return;
    const updatedProduct = {
      ...product,
      subItems: product.subItems.map(sub => 
        sub.id === subId ? { ...sub, [field]: (field === 'name' || field === 'supplier' || field === 'stockCode') ? value : Number(value) } : sub
      )
    };
    saveProductToCloud(updatedProduct);
  };

  const removeSubItem = (productId, subId) => {
    const product = products.find(p => p.id === productId);
    if(!product) return;
    const updatedProduct = {
      ...product,
      subItems: product.subItems.filter(sub => sub.id !== subId)
    };
    saveProductToCloud(updatedProduct);
  };

  // İçe/Dışa Aktar Fonksiyonları
  const exportData = () => {
    const dataStr = JSON.stringify(products, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trendyol_maliyet_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const importData = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const importedProducts = JSON.parse(e.target.result);
        if (Array.isArray(importedProducts)) {
          importedProducts.forEach(p => {
            saveProductToCloud(p); // Buluta kaydet veya güncelle
          });
        }
      } catch (err) {
        console.error('Dosya okuma hatası', err);
      }
    };
    reader.readAsText(file);
    event.target.value = null; // Aynı dosyayı tekrar seçebilmek için sıfırla
  };

  const calculations = useMemo(() => {
    let totalExpectedProfit = 0;
    let profitableCount = 0;
    let lossCount = 0;
    let lowStockCount = 0; 
    let passiveCount = 0; 

    const calculatedProducts = products.map(p => {
      const hasSubItems = p.subItems && p.subItems.length > 0;
      
      const calculatedBuyPrice = hasSubItems 
        ? p.subItems.reduce((acc, sub) => acc + (Number(sub.buyPrice) || 0), 0)
        : (Number(p.buyPrice) || 0);

      const calculatedStock = hasSubItems
        ? Math.min(...p.subItems.map(sub => Number(sub.stock) || 0))
        : (Number(p.stock) || 0);

      const commissionAmount = p.sellPrice * (p.commissionRate / 100);
      const totalCost = calculatedBuyPrice + commissionAmount + p.shippingCost + p.extraCost;
      const netProfit = p.sellPrice - totalCost;
      const profitMargin = p.sellPrice > 0 ? (netProfit / p.sellPrice) * 100 : 0;
      const isProfitable = netProfit > 0;

      totalExpectedProfit += netProfit;
      if (isProfitable) profitableCount++;
      else if (netProfit < 0) lossCount++;
      if (calculatedStock < 2) lowStockCount++;
      if (p.isPassive) passiveCount++; 

      return {
        ...p,
        calculatedBuyPrice,
        calculatedStock,
        hasSubItems,
        commissionAmount,
        totalCost,
        netProfit,
        profitMargin,
        isProfitable
      };
    });

    return {
      items: calculatedProducts,
      totalExpectedProfit,
      profitableCount,
      lossCount,
      lowStockCount,
      passiveCount
    };
  }, [products]);

  const displayItems = useMemo(() => {
    let filtered = calculations.items;

    if (filterMode === 'lowStock') {
      filtered = filtered.filter(p => p.calculatedStock < 2);
    } else if (filterMode === 'profitable') {
      filtered = filtered.filter(p => p.isProfitable);
    } else if (filterMode === 'loss') {
      filtered = filtered.filter(p => !p.isProfitable && p.netProfit < 0);
    } else if (filterMode === 'passive') {
      filtered = filtered.filter(p => p.isPassive);
    }

    if (searchTerm.trim() !== '') {
      const lowerSearch = searchTerm.toLowerCase();
      filtered = filtered.filter(p => 
        (p.name && p.name.toLowerCase().includes(lowerSearch)) || 
        (p.stockCode && p.stockCode.toLowerCase().includes(lowerSearch)) || 
        (p.hasSubItems && p.subItems.some(sub => 
          (sub.name && sub.name.toLowerCase().includes(lowerSearch)) ||
          (sub.stockCode && sub.stockCode.toLowerCase().includes(lowerSearch))
        ))
      );
    }

    filtered.sort((a, b) => {
      if (a.isPassive === b.isPassive) return 0;
      return a.isPassive ? 1 : -1; 
    });

    return filtered;
  }, [calculations.items, filterMode, searchTerm]);

  // Yüklenme Ekranı
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center font-sans">
        <Loader2 className="w-12 h-12 text-orange-500 animate-spin mb-4" />
        <p className="text-gray-600 font-medium text-lg">Verileriniz senkronize ediliyor...</p>
        <p className="text-gray-400 text-sm mt-2">Lütfen bekleyin</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 font-sans pb-24 relative overflow-hidden">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Başlık Alanı */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between bg-white p-6 rounded-2xl shadow-sm border border-gray-100 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
              <Calculator className="w-8 h-8 text-orange-500" />
              Trendyol Karlılık & Takım Analizi
            </h1>
            <div className="text-gray-500 mt-1 flex items-center gap-2">
              Ürünlerinizi, takımlarınızı ve maliyetlerinizi hesaplayın. 
              <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse inline-block"></span>
                Otomatik Kaydediliyor
              </span>
            </div>
          </div>
          
          <div className="flex items-center gap-2 w-full md:w-auto">
            <button 
              onClick={exportData}
              title="Tüm listeyi yedeğe al (İndir)"
              className="flex items-center justify-center p-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl hover:bg-gray-50 hover:text-orange-500 transition-colors shadow-sm"
            >
              <Download className="w-5 h-5" />
            </button>
            <label 
              title="Başka bilgisayardaki yedeği yükle"
              className="flex items-center justify-center p-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl hover:bg-gray-50 hover:text-orange-500 transition-colors shadow-sm cursor-pointer"
            >
              <Upload className="w-5 h-5" />
              <input type="file" accept=".json" className="hidden" onChange={importData} />
            </label>
            <button 
              onClick={addProduct}
              className="flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-5 py-2.5 rounded-xl font-medium transition-colors shadow-sm whitespace-nowrap flex-1 md:flex-none"
            >
              <Plus className="w-5 h-5" />
              Yeni Ürün
            </button>
          </div>
        </div>

        {/* Özet Kartları */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl hidden sm:block">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs md:text-sm text-gray-500 font-medium">Toplam Ürün</p>
              <p className="text-xl md:text-2xl font-bold text-gray-800">{products.length}</p>
            </div>
          </div>

          <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
            <div className={`p-3 rounded-xl hidden sm:block ${calculations.totalExpectedProfit >= 0 ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
              {calculations.totalExpectedProfit >= 0 ? <TrendingUp className="w-6 h-6" /> : <TrendingDown className="w-6 h-6" />}
            </div>
            <div>
              <p className="text-xs md:text-sm text-gray-500 font-medium">Toplam Potansiyel</p>
              <p className={`text-xl md:text-2xl font-bold ${calculations.totalExpectedProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {calculations.totalExpectedProfit.toFixed(0)} ₺
              </p>
            </div>
          </div>

          <div 
            onClick={() => setFilterMode(filterMode === 'profitable' ? 'all' : 'profitable')}
            className={`bg-white p-4 md:p-6 rounded-2xl shadow-sm border cursor-pointer transition-all flex items-center gap-4 hover:shadow-md ${filterMode === 'profitable' ? 'border-emerald-500 ring-2 ring-emerald-200' : 'border-gray-100 hover:border-emerald-200'}`}
          >
            <div className={`p-3 rounded-xl hidden sm:block transition-colors ${filterMode === 'profitable' ? 'bg-emerald-500 text-white' : 'bg-emerald-50 text-emerald-600'}`}>
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <p className={`text-xs md:text-sm font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap lg:whitespace-normal xl:whitespace-nowrap ${filterMode === 'profitable' ? 'text-emerald-700' : 'text-gray-500'}`}>
                Kardaki Ürünler
              </p>
              <p className={`text-xl md:text-2xl font-bold transition-colors ${filterMode === 'profitable' ? 'text-emerald-600' : 'text-emerald-600'}`}>
                {calculations.profitableCount}
              </p>
            </div>
          </div>

          <div 
            onClick={() => setFilterMode(filterMode === 'loss' ? 'all' : 'loss')}
            className={`bg-white p-4 md:p-6 rounded-2xl shadow-sm border cursor-pointer transition-all flex items-center gap-4 hover:shadow-md ${filterMode === 'loss' ? 'border-rose-500 ring-2 ring-rose-200' : 'border-gray-100 hover:border-rose-200'}`}
          >
            <div className={`p-3 rounded-xl hidden sm:block transition-colors ${filterMode === 'loss' ? 'bg-rose-500 text-white' : 'bg-rose-50 text-rose-600'}`}>
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className={`text-xs md:text-sm font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap lg:whitespace-normal xl:whitespace-nowrap ${filterMode === 'loss' ? 'text-rose-700' : 'text-gray-500'}`}>
                Zarardaki Ürünler
              </p>
              <p className={`text-xl md:text-2xl font-bold transition-colors ${filterMode === 'loss' ? 'text-rose-600' : 'text-rose-600'}`}>
                {calculations.lossCount}
              </p>
            </div>
          </div>

          <div 
            onClick={() => setFilterMode(filterMode === 'lowStock' ? 'all' : 'lowStock')}
            className={`bg-white p-4 md:p-6 rounded-2xl shadow-sm border cursor-pointer transition-all flex items-center gap-4 hover:shadow-md ${filterMode === 'lowStock' ? 'border-amber-500 ring-2 ring-amber-200' : 'border-gray-100 hover:border-amber-200'}`}
          >
            <div className={`p-3 rounded-xl hidden sm:block transition-colors ${filterMode === 'lowStock' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-500'}`}>
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <p className={`text-xs md:text-sm font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap lg:whitespace-normal xl:whitespace-nowrap ${filterMode === 'lowStock' ? 'text-amber-700' : 'text-gray-500'}`}>
                Kritik Stok (&lt;2) 
              </p>
              <p className={`text-xl md:text-2xl font-bold transition-colors ${filterMode === 'lowStock' ? 'text-amber-600' : 'text-amber-500'}`}>
                {calculations.lowStockCount}
              </p>
            </div>
          </div>

          <div 
            onClick={() => setFilterMode(filterMode === 'passive' ? 'all' : 'passive')}
            className={`bg-white p-4 md:p-6 rounded-2xl shadow-sm border cursor-pointer transition-all flex items-center gap-4 hover:shadow-md ${filterMode === 'passive' ? 'border-slate-500 ring-2 ring-slate-200' : 'border-gray-100 hover:border-slate-200'}`}
          >
            <div className={`p-3 rounded-xl hidden sm:block transition-colors ${filterMode === 'passive' ? 'bg-slate-500 text-white' : 'bg-slate-50 text-slate-500'}`}>
              <EyeOff className="w-6 h-6" />
            </div>
            <div>
              <p className={`text-xs md:text-sm font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap lg:whitespace-normal xl:whitespace-nowrap ${filterMode === 'passive' ? 'text-slate-700' : 'text-gray-500'}`}>
                Pasif Ürünler
              </p>
              <p className={`text-xl md:text-2xl font-bold transition-colors ${filterMode === 'passive' ? 'text-slate-600' : 'text-slate-500'}`}>
                {calculations.passiveCount}
              </p>
            </div>
          </div>
        </div>

        {/* Filtre Aktif Uyarı Şeridi */}
        {filterMode !== 'all' && (
          <div className={`border rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm animate-in fade-in slide-in-from-top-2 ${
            filterMode === 'lowStock' ? 'bg-amber-50 border-amber-200' : 
            filterMode === 'profitable' ? 'bg-emerald-50 border-emerald-200' : 
            filterMode === 'passive' ? 'bg-slate-50 border-slate-200' :
            'bg-rose-50 border-rose-200'
          }`}>
            <div className={`flex items-center gap-3 ${
              filterMode === 'lowStock' ? 'text-amber-800' : 
              filterMode === 'profitable' ? 'text-emerald-800' : 
              filterMode === 'passive' ? 'text-slate-800' :
              'text-rose-800'
            }`}>
              <div className="bg-white p-2 rounded-full shadow-sm">
                {filterMode === 'lowStock' && <AlertTriangle className="w-5 h-5 text-amber-500" />}
                {filterMode === 'profitable' && <TrendingUp className="w-5 h-5 text-emerald-500" />}
                {filterMode === 'loss' && <AlertCircle className="w-5 h-5 text-rose-500" />}
                {filterMode === 'passive' && <EyeOff className="w-5 h-5 text-slate-500" />}
              </div>
              <p className="text-sm font-medium">
                {filterMode === 'lowStock' && <>Şu anda sadece <strong className="font-bold">Stok Adedi 2'nin altında</strong> olan {calculations.lowStockCount} ürünü görüntülüyorsunuz.</>}
                {filterMode === 'profitable' && <>Şu anda sadece <strong className="font-bold">Kâr ettiğiniz</strong> {calculations.profitableCount} ürünü görüntülüyorsunuz.</>}
                {filterMode === 'loss' && <>Şu anda sadece <strong className="font-bold">Zarar ettiğiniz</strong> {calculations.lossCount} ürünü görüntülüyorsunuz.</>}
                {filterMode === 'passive' && <>Şu anda sadece <strong className="font-bold">Pasife aldığınız</strong> {calculations.passiveCount} ürünü görüntülüyorsunuz.</>}
              </p>
            </div>
            <button 
              onClick={() => setFilterMode('all')}
              className={`flex items-center gap-2 bg-white border px-4 py-2 rounded-lg font-medium text-sm transition-all shadow-sm w-full sm:w-auto justify-center ${
                filterMode === 'lowStock' ? 'border-amber-200 text-amber-700 hover:bg-amber-100 hover:border-amber-300' : 
                filterMode === 'profitable' ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300' : 
                filterMode === 'passive' ? 'border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300' : 
                'border-rose-200 text-rose-700 hover:bg-rose-100 hover:border-rose-300'
              }`}
            >
              <FilterX className="w-4 h-4" />
              Filtreyi Temizle
            </button>
          </div>
        )}

        {/* Arama Çubuğu */}
        <div className="flex items-center justify-between bg-white p-2 pl-4 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center gap-3 w-full sm:w-96">
            <Search className="w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Ürün adı veya parça kodu ile ara..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-transparent border-none focus:ring-0 text-sm text-gray-700 placeholder-gray-400 py-2 outline-none"
            />
          </div>
          {searchTerm && (
            <button 
              onClick={() => setSearchTerm('')}
              className="text-xs font-medium text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-lg transition-colors mr-2"
            >
              Temizle
            </button>
          )}
        </div>

        {/* Veri Tablosu */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-visible relative">
          <div className="overflow-x-auto pb-32">
            <table className="w-full text-left border-collapse min-w-max">
              <thead>
                <tr className="bg-gray-50 border-b-2 border-gray-200 text-sm font-medium text-gray-600">
                  <th className="p-4 w-10"></th>
                  <th className="p-4 w-12 text-center text-xs font-bold text-orange-600">DÜZENLE</th>
                  <th className="p-4 whitespace-nowrap text-center w-20">Fotoğraf</th>
                  <th className="p-4 whitespace-nowrap">Parça Kodu</th>
                  <th className="p-4 whitespace-nowrap bg-orange-50/50 text-orange-800">Satış Fiyatı</th>
                  <th className="p-4 whitespace-nowrap">Tedarikçi</th>
                  <th className="p-4 whitespace-nowrap text-center">Stok Adedi</th>
                  <th className="p-4 whitespace-nowrap">Alış Maliyeti</th>
                  <th className="p-4 whitespace-nowrap">Komisyon (%)</th>
                  <th className="p-4 whitespace-nowrap">Kargo</th>
                  <th className="p-4 whitespace-nowrap">Ek Gider</th>
                  <th className="p-4 whitespace-nowrap bg-gray-100">Kesinti</th>
                  <th className="p-4 whitespace-nowrap bg-blue-50">Net Kar/Zarar</th>
                  <th className="p-4 whitespace-nowrap text-center">Durum</th>
                  <th className="p-4 whitespace-nowrap text-center">Yüklenme Tarihi</th>
                  <th className="p-4 whitespace-nowrap text-center">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y-0">
                {displayItems.map((product) => (
                  <React.Fragment key={product.id}>
                    <tr className={`hover:bg-gray-50/30 transition-colors ${product.hasSubItems ? 'bg-gray-50/20' : ''} ${product.isPassive ? 'opacity-60' : ''}`}>
                      <td className="p-3 text-center border-b-0 pb-1 align-bottom">
                        {product.hasSubItems && (
                          <button onClick={() => toggleExpand(product.id)} className="text-gray-400 hover:text-gray-700 p-1">
                            {product.isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                          </button>
                        )}
                      </td>
                      <td className="p-3 text-center border-b-0 pb-1 align-bottom">
                        <button 
                          onClick={() => updateProduct(product.id, 'isEditing', !product.isEditing)}
                          className={`p-2 rounded-xl transition-all shadow-sm flex items-center justify-center mx-auto ${
                            product.isEditing
                              ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                              : 'bg-white border border-gray-200 text-gray-400 hover:text-orange-500 hover:border-orange-300 hover:shadow-md'
                          }`}
                          title={product.isEditing ? 'Değişiklikleri Kaydet' : 'Ürünü Düzenle'}
                        >
                          {product.isEditing ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                        </button>
                      </td>
                      <td colSpan="14" className="p-3 border-b-0 pb-1 pl-0">
                        <div className="flex flex-col gap-1 w-full max-w-4xl">
                          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider ml-1">Ürün Adı (Maksimum 100 Karakter)</label>
                          <input 
                            type="text" 
                            maxLength={100}
                            value={product.name} 
                            readOnly={!product.isEditing}
                            onChange={(e) => updateProduct(product.id, 'name', e.target.value)}
                            placeholder={product.isEditing ? "Ürün Adını Buraya Girin..." : ""}
                            className={`w-full sm:text-base px-3 py-2 rounded-lg transition-colors font-bold ${
                              product.isEditing 
                                ? 'bg-white border-gray-200 border focus:ring-orange-500 focus:border-orange-500 shadow-sm text-gray-800' 
                                : 'bg-transparent border-transparent outline-none cursor-default text-gray-700'
                            }`}
                          />
                        </div>
                      </td>
                    </tr>

                    <tr className={`hover:bg-gray-50/30 transition-colors border-b-2 border-gray-100 ${product.hasSubItems ? 'bg-gray-50/20' : ''} ${product.isPassive ? 'opacity-60' : ''}`}>
                      <td className="p-0 border-t-0"></td>
                      <td className="p-0 border-t-0"></td>
                      <td className="p-3 pt-1 border-t-0 relative">
                        <div className="w-14 h-14 bg-gray-100 rounded-lg border border-dashed border-gray-300 flex items-center justify-center overflow-visible relative group mx-auto mt-1">
                          {product.image ? (
                            <>
                              <img src={product.image} alt="Ürün" className="w-full h-full object-cover rounded-lg" />
                              {product.isEditing && (
                                <button 
                                  onClick={() => { setEditingImageId(product.id); setTempImageUrl(product.image || ''); }}
                                  className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer rounded-lg border-none"
                                >
                                  <Link className="w-4 h-4 text-white mb-0.5" />
                                  <span className="text-white text-[10px] font-medium">Link Değiş</span>
                                </button>
                              )}
                            </>
                          ) : (
                            product.isEditing ? (
                              <button 
                                onClick={() => { setEditingImageId(product.id); setTempImageUrl(''); }}
                                className="cursor-pointer w-full h-full flex flex-col items-center justify-center text-gray-400 hover:text-orange-500 transition-colors hover:bg-orange-50/50 rounded-lg border-none bg-transparent"
                              >
                                <Link className="w-5 h-5 mb-0.5" />
                                <span className="text-[9px] font-medium">Link Ekle</span>
                              </button>
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <Camera className="w-5 h-5 text-gray-300 opacity-50" />
                              </div>
                            )
                          )}
                        </div>
                        
                        {editingImageId === product.id && (
                          <div className="absolute top-16 left-1/2 -translate-x-1/2 mt-1 bg-white shadow-xl border border-gray-200 p-3 rounded-xl z-50 w-72 flex flex-col gap-2 before:content-[''] before:absolute before:-top-2 before:left-1/2 before:-translate-x-1/2 before:border-8 before:border-transparent before:border-b-white">
                            <label className="text-xs font-bold text-gray-700">Resim Linki (URL) Ekle</label>
                            <p className="text-[10px] text-gray-500 leading-tight">Farklı bilgisayarlarda görünmesi için ürün görselinin internetteki linkini buraya yapıştırın.</p>
                            <div className="flex gap-2 mt-1">
                              <input 
                                type="text" 
                                value={tempImageUrl} 
                                onChange={e => setTempImageUrl(e.target.value)} 
                                placeholder="https://..." 
                                className="text-xs border border-gray-200 p-2 rounded-lg w-full focus:ring-orange-500 focus:border-orange-500 outline-none" 
                              />
                              <button onClick={() => { updateProduct(product.id, 'image', tempImageUrl); setEditingImageId(null); }} className="bg-orange-500 hover:bg-orange-600 text-white text-xs px-3 rounded-lg font-medium transition-colors">Kaydet</button>
                              <button onClick={() => setEditingImageId(null)} className="bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs px-3 rounded-lg transition-colors">İptal</button>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="p-3 pt-1 w-56 border-t-0 align-bottom">
                        <div className="flex flex-col gap-1">
                          <label className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider ml-1">Parça Kodu</label>
                          <input 
                            type="text" 
                            value={product.stockCode || ''} 
                            readOnly={!product.isEditing}
                            onChange={(e) => updateProduct(product.id, 'stockCode', e.target.value)}
                            placeholder={product.isEditing ? "Parça Kodu" : "-"}
                            className={`w-full sm:text-sm px-3 py-2 rounded-lg transition-colors font-mono text-xs uppercase ${
                              product.isEditing
                                ? 'bg-white border-gray-200 border focus:ring-orange-500 focus:border-orange-500'
                                : 'bg-transparent border-transparent outline-none cursor-default text-gray-600'
                            }`}
                          />
                        </div>
                      </td>
                      <td className="p-3 pt-1 w-32 bg-orange-50/20 border-t-0 align-bottom">
                        <div className="relative">
                          <input 
                            type="number" 
                            value={product.sellPrice || ''} 
                            readOnly={!product.isEditing}
                            onChange={(e) => updateProduct(product.id, 'sellPrice', e.target.value)}
                            className={`w-full sm:text-sm px-3 py-2 rounded-lg transition-colors text-right font-bold pr-7 ${
                              product.isEditing
                                ? 'bg-white border-orange-200 border focus:ring-orange-500 focus:border-orange-500 text-orange-600'
                                : 'bg-transparent border-transparent outline-none cursor-default text-orange-700'
                            }`}
                          />
                          <span className="absolute right-3 top-2.5 text-orange-600 font-bold text-sm">₺</span>
                        </div>
                      </td>
                      <td className="p-3 pt-1 w-40 border-t-0 align-bottom">
                        {product.hasSubItems ? (
                          <span className="text-xs font-medium text-gray-400 bg-gray-100 px-2 py-1.5 rounded-md flex items-center gap-1 mt-1 mb-1">
                            <Layers className="w-3 h-3" /> Takım ({product.subItems.length} Parça)
                          </span>
                        ) : (
                          <input 
                            type="text" 
                            value={product.supplier} 
                            readOnly={!product.isEditing}
                            onChange={(e) => updateProduct(product.id, 'supplier', e.target.value)}
                            placeholder={product.isEditing ? "Tedarikçi Adı" : "-"}
                            className={`w-full sm:text-sm px-3 py-2 rounded-lg transition-colors ${
                              product.isEditing
                                ? 'bg-white border-gray-200 border focus:ring-orange-500 focus:border-orange-500 text-gray-700'
                                : 'bg-transparent border-transparent outline-none cursor-default text-gray-600'
                            }`}
                          />
                        )}
                      </td>
                      <td className="p-3 pt-1 w-28 border-t-0 align-bottom">
                        <input 
                          type="number" 
                          value={product.calculatedStock || ''} 
                          readOnly={!product.isEditing || product.hasSubItems}
                          onChange={(e) => {
                            if (!product.hasSubItems) updateProduct(product.id, 'stock', e.target.value)
                          }}
                          placeholder={product.isEditing && !product.hasSubItems ? "Stok" : "-"}
                          className={`w-full sm:text-sm px-3 py-2 rounded-lg text-center transition-colors ${
                            product.hasSubItems
                              ? 'bg-gray-100 border-transparent text-gray-600 font-semibold cursor-not-allowed'
                              : product.isEditing
                                ? 'bg-white border-gray-200 border focus:ring-orange-500 focus:border-orange-500'
                                : 'bg-transparent border-transparent outline-none cursor-default text-gray-700'
                          } ${product.calculatedStock < 2 ? 'text-amber-600 font-bold bg-amber-50' : ''}`}
                        />
                      </td>
                      <td className="p-3 pt-1 w-32 border-t-0 align-bottom">
                        <div className="relative">
                          <input 
                            type="number" 
                            value={product.calculatedBuyPrice || ''} 
                            readOnly={!product.isEditing || product.hasSubItems}
                            onChange={(e) => {
                              if (!product.hasSubItems) updateProduct(product.id, 'buyPrice', e.target.value)
                            }}
                            className={`w-full sm:text-sm px-3 py-2 rounded-lg text-right pr-7 transition-colors ${
                              product.hasSubItems
                                ? 'bg-gray-100 border-transparent text-gray-600 font-semibold cursor-not-allowed'
                                : product.isEditing
                                  ? 'bg-white border-gray-200 border focus:ring-orange-500 focus:border-orange-500'
                                  : 'bg-transparent border-transparent outline-none cursor-default text-gray-700'
                            }`}
                          />
                          <span className={`absolute right-3 top-2.5 text-sm ${product.hasSubItems ? 'text-gray-400' : 'text-gray-500'}`}>₺</span>
                        </div>
                      </td>
                      <td className="p-3 pt-1 w-28 border-t-0 align-bottom">
                        <div className="relative">
                          <input 
                            type="number" 
                            value={product.commissionRate || ''} 
                            readOnly={!product.isEditing}
                            onChange={(e) => updateProduct(product.id, 'commissionRate', e.target.value)}
                            className={`w-full sm:text-sm px-3 py-2 rounded-lg text-right pr-6 transition-colors ${
                              product.isEditing
                                ? 'bg-white border-gray-200 border focus:ring-orange-500 focus:border-orange-500'
                                : 'bg-transparent border-transparent outline-none cursor-default text-gray-700'
                            }`}
                          />
                          <span className="absolute right-3 top-2.5 text-gray-400 text-sm">%</span>
                        </div>
                      </td>
                      <td className="p-3 pt-1 w-28 border-t-0 align-bottom">
                        <div className="relative">
                          <input 
                            type="number" 
                            value={product.shippingCost || ''} 
                            readOnly={!product.isEditing}
                            onChange={(e) => updateProduct(product.id, 'shippingCost', e.target.value)}
                            className={`w-full sm:text-sm px-3 py-2 rounded-lg text-right pr-7 transition-colors ${
                              product.isEditing
                                ? 'bg-white border-gray-200 border focus:ring-orange-500 focus:border-orange-500'
                                : 'bg-transparent border-transparent outline-none cursor-default text-gray-700'
                            }`}
                          />
                          <span className="absolute right-3 top-2.5 text-gray-400 text-sm">₺</span>
                        </div>
                      </td>
                      <td className="p-3 pt-1 w-28 border-t-0 align-bottom">
                        <div className="relative">
                          <input 
                            type="number" 
                            value={product.extraCost || ''} 
                            readOnly={!product.isEditing}
                            onChange={(e) => updateProduct(product.id, 'extraCost', e.target.value)}
                            className={`w-full sm:text-sm px-3 py-2 rounded-lg text-right pr-7 transition-colors ${
                              product.isEditing
                                ? 'bg-white border-gray-200 border focus:ring-orange-500 focus:border-orange-500'
                                : 'bg-transparent border-transparent outline-none cursor-default text-gray-700'
                            }`}
                          />
                          <span className="absolute right-3 top-2.5 text-gray-400 text-sm">₺</span>
                        </div>
                      </td>
                      <td className="p-3 pt-1 bg-gray-50/50 text-right font-medium text-gray-500 text-sm border-t-0 align-bottom pb-3">
                        -{product.commissionAmount.toFixed(2)} ₺
                      </td>
                      <td className={`p-3 pt-1 bg-blue-50/30 text-right border-t-0 align-bottom pb-2`}>
                        <div className={`flex flex-col items-end justify-center font-bold ${product.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                          <span>{product.netProfit.toFixed(2)} ₺</span>
                          <span className="text-xs font-normal opacity-75">
                            {product.profitMargin > 0 ? '+' : ''}{product.profitMargin.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="p-3 pt-1 text-center border-t-0 align-bottom pb-2">
                        <div className="flex flex-col items-center justify-center">
                          <label className={`relative inline-flex items-center ${product.isEditing ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`} title={!product.isEditing ? 'Değiştirmek için düzenle butonuna basın' : (product.isPassive ? 'Aktif Yap' : 'Pasife Al')}>
                            <input 
                              type="checkbox" 
                              className="sr-only peer" 
                              checked={product.isPassive || false} 
                              disabled={!product.isEditing}
                              onChange={(e) => updateProduct(product.id, 'isPassive', e.target.checked)} 
                            />
                            <div className="w-9 h-5 bg-emerald-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-slate-400"></div>
                          </label>
                          <span className={`text-[10px] font-medium mt-1 ${product.isPassive ? 'text-slate-500' : 'text-emerald-600'}`}>
                            {product.isPassive ? 'Pasif' : 'Aktif'}
                          </span>
                        </div>
                      </td>
                      <td className="p-3 pt-1 text-center border-t-0 align-bottom pb-3">
                        <div className="text-xs font-medium text-gray-500">
                          {product.creationDate || 'Tarih Yok'}
                        </div>
                      </td>
                      <td className="p-3 pt-1 border-t-0 align-bottom pb-2">
                        {product.isEditing ? (
                          <div className="flex items-center justify-center gap-2">
                            <button 
                              onClick={() => addSubItem(product.id)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-blue-200 text-xs font-medium flex items-center gap-1"
                              title="Alt Parça / Takım Elemanı Ekle"
                            >
                              <Plus className="w-3.5 h-3.5" /> Parça Ekle
                            </button>
                            <button 
                              onClick={() => removeProduct(product.id)}
                              className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                              title="Ana Ürünü Sil"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="text-center text-gray-300 text-[10px] font-medium uppercase tracking-widest flex justify-center mt-2 mb-1" title="Silmek veya düzenlemek için soldaki kaleme tıklayın">
                            Kilitli
                          </div>
                        )}
                      </td>
                    </tr>

                    {product.hasSubItems && product.isExpanded && product.subItems.map((subItem, index) => (
                      <React.Fragment key={subItem.id}>
                        <tr className={`bg-gray-50 border-l-4 border-l-blue-400 ${product.isPassive ? 'opacity-60' : ''}`}>
                          <td className="p-0 border-b-0"></td>
                          <td className="p-0 border-b-0"></td>
                          <td colSpan="14" className="p-3 pb-1 border-b-0 pl-6 relative">
                            <div className="absolute left-2 top-0 bottom-0 w-px bg-gray-300"></div>
                            <div className="absolute left-2 top-1/2 w-3 h-px bg-gray-300"></div>
                            <div className="flex flex-col gap-1 mt-2">
                              <label className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider ml-1">{index + 1}. Alt Parça Adı</label>
                              <input 
                                type="text" 
                                maxLength={100}
                                value={subItem.name} 
                                readOnly={!product.isEditing}
                                onChange={(e) => updateSubItem(product.id, subItem.id, 'name', e.target.value)}
                                placeholder={product.isEditing ? "Parça Adı..." : "-"}
                                className={`w-full sm:text-sm px-3 py-1.5 rounded-lg transition-colors font-medium ${
                                  product.isEditing
                                    ? 'bg-white border-gray-200 border focus:ring-blue-500 focus:border-blue-500 text-gray-700'
                                    : 'bg-transparent border-transparent outline-none cursor-default text-gray-600'
                                }`}
                              />
                            </div>
                          </td>
                        </tr>
                        
                        <tr className={`bg-gray-50 border-l-4 border-l-blue-400 border-b border-gray-200 ${product.isPassive ? 'opacity-60' : ''}`}>
                          <td className="p-0 border-t-0"></td>
                          <td className="p-0 border-t-0"></td>
                          <td className="p-3 pt-1 border-t-0 relative">
                            <div className="absolute left-2 top-0 bottom-0 w-px bg-gray-300"></div>
                          </td>
                          <td className="p-3 pt-1 w-56 border-t-0 align-bottom">
                            <div className="flex flex-col gap-1">
                              <label className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider ml-1">Parça Kodu</label>
                              <input 
                                type="text" 
                                value={subItem.stockCode || ''} 
                                readOnly={!product.isEditing}
                                onChange={(e) => updateSubItem(product.id, subItem.id, 'stockCode', e.target.value)}
                                placeholder={product.isEditing ? "Parça Kodu" : "-"}
                                className={`w-full sm:text-sm px-3 py-1.5 rounded-lg transition-colors font-mono text-xs uppercase ${
                                  product.isEditing
                                    ? 'bg-white border-gray-200 border focus:ring-blue-500 focus:border-blue-500'
                                    : 'bg-transparent border-transparent outline-none cursor-default text-gray-500'
                                }`}
                              />
                            </div>
                          </td>
                          <td className="p-3 pt-1 bg-gray-100 text-xs text-gray-400 text-center border-t-0 align-bottom pb-3">-</td>
                          <td className="p-3 pt-1 border-t-0 align-bottom">
                             <input 
                              type="text" 
                              value={subItem.supplier} 
                              readOnly={!product.isEditing}
                              onChange={(e) => updateSubItem(product.id, subItem.id, 'supplier', e.target.value)}
                              placeholder={product.isEditing ? "Parça Tedarikçisi" : "-"}
                              className={`w-full sm:text-sm px-3 py-1.5 rounded-lg transition-colors ${
                                product.isEditing
                                  ? 'bg-white border-gray-200 border focus:ring-blue-500 focus:border-blue-500 text-gray-700'
                                  : 'bg-transparent border-transparent outline-none cursor-default text-gray-600'
                              }`}
                            />
                          </td>
                          <td className="p-3 pt-1 w-28 border-t-0 align-bottom">
                            <input 
                              type="number" 
                              value={subItem.stock || ''} 
                              readOnly={!product.isEditing}
                              onChange={(e) => updateSubItem(product.id, subItem.id, 'stock', e.target.value)}
                              placeholder={product.isEditing ? "Stok" : "-"}
                              className={`w-full sm:text-sm px-3 py-1.5 rounded-lg text-center transition-colors ${
                                product.isEditing
                                  ? 'bg-white border-gray-200 border focus:ring-blue-500 focus:border-blue-500 font-medium'
                                  : 'bg-transparent border-transparent outline-none cursor-default text-gray-700'
                              } ${subItem.stock < 2 ? 'text-amber-600 bg-amber-50 font-bold' : ''}`}
                            />
                          </td>
                          <td className="p-3 pt-1 w-32 border-t-0 align-bottom">
                            <div className="relative">
                              <input 
                                type="number" 
                                value={subItem.buyPrice || ''} 
                                readOnly={!product.isEditing}
                                onChange={(e) => updateSubItem(product.id, subItem.id, 'buyPrice', e.target.value)}
                                placeholder={product.isEditing ? "Maliyet" : "-"}
                                className={`w-full sm:text-sm px-3 py-1.5 rounded-lg text-right pr-7 transition-colors ${
                                  product.isEditing
                                    ? 'bg-white border-gray-200 border focus:ring-blue-500 focus:border-blue-500 font-medium text-blue-700'
                                    : 'bg-transparent border-transparent outline-none cursor-default text-gray-700'
                                }`}
                              />
                              <span className="absolute right-3 top-1.5 text-blue-700 font-medium text-sm">₺</span>
                            </div>
                          </td>
                          <td className="p-3 pt-1 bg-gray-100/50 border-t-0 align-bottom"></td>
                          <td className="p-3 pt-1 bg-gray-100/50 border-t-0 align-bottom"></td>
                          <td className="p-3 pt-1 bg-gray-100/50 border-t-0 align-bottom"></td>
                          <td className="p-3 pt-1 bg-gray-100/50 border-t-0 align-bottom"></td>
                          <td className="p-3 pt-1 bg-gray-100/50 border-t-0 align-bottom"></td>
                          <td className="p-3 pt-1 bg-gray-100/50 border-t-0 align-bottom"></td>
                          <td className="p-3 pt-1 bg-gray-100/50 border-t-0 align-bottom"></td>
                          <td className="p-3 pt-1 text-center border-t-0 align-bottom pb-2">
                            {product.isEditing && (
                               <button 
                                onClick={() => removeSubItem(product.id, subItem.id)}
                                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                title="Parçayı Sil"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      </React.Fragment>
                    ))}
                  </React.Fragment>
                ))}
                
                {displayItems.length === 0 && (
                  <tr>
                    <td colSpan="16" className="p-12 text-center text-gray-500">
                      {searchTerm !== '' ? `"${searchTerm}" aramasıyla eşleşen ürün bulunamadı.` : 
                       filterMode === 'lowStock' ? 'Harika! Stok adedi 2\'nin altında olan kritik ürününüz bulunmuyor.' : 
                       filterMode === 'profitable' ? 'Şu anda kâr ettiğiniz bir ürün bulunmuyor.' : 
                       filterMode === 'loss' ? 'Harika! Zarar ettiğiniz bir ürün bulunmuyor.' : 
                       filterMode === 'passive' ? 'Pasife alınmış bir ürününüz bulunmuyor.' : 
                       'Listeniz şu an boş. Başlamak için "Yeni Ürün Ekle" butonuna tıklayın.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        
        {/* Bilgilendirme Notu */}
        <div className="bg-blue-50 text-blue-800 p-4 rounded-xl text-sm flex gap-3 shadow-sm border border-blue-100">
          <AlertCircle className="w-6 h-6 shrink-0 text-blue-500" />
          <div className="space-y-1">
            <p><strong>Yedekle / Yükle (Yeni Özellik):</strong> "Yeni Ürün" butonunun solundaki <Download className="w-4 h-4 inline" /> ikonuna basarak tüm verilerinizi bilgisayarınıza dosya olarak indirebilirsiniz. Farklı bir bilgisayara geçtiğinizde ise yanındaki <Upload className="w-4 h-4 inline" /> ikonuna basarak indirdiğiniz bu dosyayı yükleyip kaldığınız yerden devam edebilirsiniz.</p>
          </div>
        </div>

      </div>
    </div>
  );
}
