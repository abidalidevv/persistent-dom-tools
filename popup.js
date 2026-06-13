
// Inspect Lock - Popup Script
// Handles UI interactions and communicates with content script

class PopupManager {
  constructor() {
    this.toggleBtn = document.getElementById("toggle");
    this.releaseBtn = document.getElementById("release");
    this.statusText = document.getElementById("status");
    this.lockIcon = this.toggleBtn.querySelector('.lock-icon');
    
    this.init();
  }

  async init() {
    // Load current state
    await this.loadCurrentState();
    
    // Set up event listeners
    this.setupEventListeners();
  }

  async loadCurrentState() {
    try {
      const data = await chrome.storage.local.get(["lockEnabled"]);
      const isLocked = data.lockEnabled === true; // Only true if explicitly set to true
      
      this.updateUI(isLocked);
    } catch (error) {
      console.error('Error loading state:', error);
      this.showError('Failed to load state');
    }
  }

  updateUI(isLocked) {
    if (isLocked) {
      this.toggleBtn.innerHTML = '<span class="lock-icon locked"></span>Lock Enabled';
      this.toggleBtn.classList.remove('disabled');
      this.statusText.textContent = 'Changes will persist across reloads.';
      this.statusText.className = 'status success';
    } else {
      this.toggleBtn.innerHTML = '<span class="lock-icon unlocked"></span>Lock Disabled';
      this.toggleBtn.classList.add('disabled');
      this.statusText.textContent = 'Changes will NOT persist.';
      this.statusText.className = 'status warning';
    }
  }

  setupEventListeners() {
    // Toggle lock on/off
    this.toggleBtn.addEventListener("click", async () => {
      await this.toggleLock();
    });

    // Release button → clear all saved changes
    this.releaseBtn.addEventListener("click", async () => {
      await this.releaseAllChanges();
    });
  }

  async toggleLock() {
    try {
      const data = await chrome.storage.local.get(["lockEnabled"]);
      const newValue = !data.lockEnabled;
      
      // Update storage
      await chrome.storage.local.set({ lockEnabled: newValue });
      
      // Update UI
      this.updateUI(newValue);
      
      // Notify content script
      await this.notifyContentScript('updateLockStatus', { enabled: newValue });
      
      // Show success message
      this.showSuccess(newValue ? 'Lock enabled!' : 'Lock disabled!');
      
    } catch (error) {
      console.error('Error toggling lock:', error);
      this.showError('Failed to toggle lock');
    }
  }

  async releaseAllChanges() {
    try {
      // Show confirmation
      this.statusText.textContent = 'Releasing all changes...';
      this.statusText.className = 'status warning';
      
      // Clear all storage
      await chrome.storage.local.clear();
      
      // Set lock to disabled
      await chrome.storage.local.set({ lockEnabled: false });
      
      // Update UI
      this.updateUI(false);
      
      // Notify content script to clear current page changes
      await this.notifyContentScript('clearChanges');
      
      // Show success message
      this.showSuccess('All changes released!');
      
    } catch (error) {
      console.error('Error releasing changes:', error);
      this.showError('Failed to release changes');
    }
  }

  async notifyContentScript(action, data = {}) {
    try {
      // Get the active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (tab) {
        // Send message to content script
        await chrome.tabs.sendMessage(tab.id, { action, ...data });
      }
    } catch (error) {
      console.warn('Could not notify content script:', error);
      // This is normal if no content script is running
    }
  }

  showSuccess(message) {
    this.statusText.textContent = message;
    this.statusText.className = 'status success';
    
    // Reset message after 3 seconds
    setTimeout(() => {
      this.loadCurrentState();
    }, 3000);
  }

  showError(message) {
    this.statusText.textContent = message;
    this.statusText.className = 'status warning';
    
    // Reset message after 3 seconds
    setTimeout(() => {
      this.loadCurrentState();
    }, 3000);
  }
}

// Initialize popup when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new PopupManager();
});

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const unique = arr => [...new Set(arr)];

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const unique = arr => [...new Set(arr)];

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const sleep = ms => new Promise(res => setTimeout(res, ms));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const sleep = ms => new Promise(res => setTimeout(res, ms));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const sleep = ms => new Promise(res => setTimeout(res, ms));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const unique = arr => [...new Set(arr)];

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const deepClone = obj => JSON.parse(JSON.stringify(obj));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const unique = arr => [...new Set(arr)];

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const unique = arr => [...new Set(arr)];

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const unique = arr => [...new Set(arr)];

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const unique = arr => [...new Set(arr)];

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const sleep = ms => new Promise(res => setTimeout(res, ms));


const flatten = (arr, depth = 1) => arr.flat(depth);


const getNestedValue = (obj, path, fallback = undefined) =>
  path.split('.').reduce((acc, key) => acc?.[key], obj) ?? fallback;


const formatCurrency = (amount, currency = 'USD', locale = 'en-US') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);


const toCamelCase = (str) =>
  str.replace(/[-_](.)/g, (_, c) => c.toUpperCase());


const sleep = (ms) => new Promise((res) => setTimeout(res, ms));


const formatCurrency = (amount, currency = 'USD', locale = 'en-US') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);


const isValidEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);


const isValidEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);


const deepClone = (obj) => JSON.parse(JSON.stringify(obj));


const toKebabCase = (str) =>
  str.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();


const groupBy = (arr, key) =>
  arr.reduce((acc, item) => {
    const k = typeof key === 'function' ? key(item) : item[key];
    (acc[k] = acc[k] || []).push(item);
    return acc;
  }, {});


const pipe = (...fns) => (value) => fns.reduce((v, fn) => fn(v), value);


const compose = (...fns) => (value) => fns.reduceRight((v, fn) => fn(v), value);


const parseQueryString = (search = window.location.search) =>
  Object.fromEntries(new URLSearchParams(search));


async function fetchJSON(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  return res.json();
}


const range = (start, end, step = 1) => {
  const result = [];
  for (let i = start; i < end; i += step) result.push(i);
  return result;
};

// [2026-05-19 10:17:00]
// update


const compose = (...fns) => (value) => fns.reduceRight((v, fn) => fn(v), value);


const getNestedValue = (obj, path, fallback = undefined) =>
  path.split('.').reduce((acc, key) => acc?.[key], obj) ?? fallback;


const generateId = (length = 8) =>
  Math.random().toString(36).substring(2, 2 + length);


const flatten = (arr, depth = 1) => arr.flat(depth);


const retry = async (fn, attempts = 3, delay = 500) => {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === attempts - 1) throw err;
      await sleep(delay * (i + 1));
    }
  }
};


const storage = {
  get: (key, fallback = null) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  remove: (key) => localStorage.removeItem(key),
};

// [2026-02-02 09:00:00]
// update

// [2026-04-08 09:00:00]
// update

// [2026-04-08 11:34:00]
// update

// [2026-04-22 09:00:00]
// update

// [2026-05-09 09:00:00]
// update

// [2026-07-06 09:00:00]
// update

// [2026-02-04 09:00:00]
// update

// [2026-06-17 11:34:00]
// update

// [2026-01-01 09:00:00]
// update

// [2026-02-27 09:00:00]
// update

// [2026-03-13 09:00:00]
// update

// [2026-04-21 11:34:00]
// update

// [2026-05-22 10:17:00]
// update

// [2026-07-28 10:17:00]
// update

// [2026-04-24 10:17:00]
// update

// [2026-05-03 10:17:00]
// update

// [2026-05-03 11:34:00]
// update

// [2026-06-13 09:00:00]
// update
