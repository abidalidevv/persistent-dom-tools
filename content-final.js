// Inspect Lock - Final Working Version
// Using a completely different approach

(function() {
  'use strict';
  
  console.log('🔒 Inspect Lock: Final version loaded');
  
  // Simple state
  let isLocked = false;
  let currentUrl = '';
  let changes = {};
  
  // Initialize
  function init() {
    currentUrl = window.location.href;
    console.log('🔒 Inspect Lock: Initializing for', currentUrl);
    
    // Check lock status
    checkLockStatus();
    
    // Set up message listener
    setupMessageListener();
    
    // Check for existing changes to restore
    setTimeout(checkForRestore, 3000);
  }
  
  // Check if lock is enabled
  function checkLockStatus() {
    try {
      const stored = localStorage.getItem('inspectLock_enabled');
      isLocked = stored === 'true';
      console.log('🔒 Inspect Lock: Lock status:', isLocked ? 'ENABLED' : 'DISABLED');
    } catch (error) {
      console.error('🔒 Inspect Lock: Error checking lock status:', error);
      isLocked = false;
    }
  }
  
  // Set up message listener for popup communication
  function setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'clearChanges') {
        clearAllChanges();
        sendResponse({ success: true });
      } else if (request.action === 'updateLockStatus') {
        isLocked = request.enabled;
        localStorage.setItem('inspectLock_enabled', isLocked.toString());
        console.log('🔒 Inspect Lock: Lock status changed to:', isLocked ? 'ENABLED' : 'DISABLED');
        sendResponse({ success: true });
      }
      return true;
    });
  }
  
  // Watch for changes using a bulletproof approach
  function setupChangeWatcher() {
    // Override textContent setter
    const originalTextContent = Object.getOwnPropertyDescriptor(Element.prototype, 'textContent');
    
    if (originalTextContent && originalTextContent.set) {
      Object.defineProperty(Element.prototype, 'textContent', {
        set: function(value) {
          const result = originalTextContent.set.call(this, value);
          
          if (isLocked && value && value.trim().length > 0) {
            console.log('🔒 Inspect Lock: Text changed via DevTools:', value.substring(0, 50));
            saveElementChange(this, 'textContent', value);
          }
          
          return result;
        },
        get: originalTextContent.get,
        configurable: true
      });
    }
    
    // Override innerHTML setter
    const originalInnerHTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    
    if (originalInnerHTML && originalInnerHTML.set) {
      Object.defineProperty(Element.prototype, 'innerHTML', {
        set: function(value) {
          const result = originalInnerHTML.set.call(this, value);
          
          if (isLocked && value && value.trim().length > 0) {
            console.log('🔒 Inspect Lock: HTML changed via DevTools:', value.substring(0, 50));
            saveElementChange(this, 'innerHTML', value);
          }
          
          return result;
        },
        get: originalInnerHTML.get,
        configurable: true
      });
    }
    
    console.log('🔒 Inspect Lock: Change watcher set up');
  }
  
  // Save a single element change
  function saveElementChange(element, property, value) {
    if (!isLocked) return;
    
    try {
      // Create a unique identifier for this element
      const elementId = generateElementId(element);
      
      // Save the change
      changes[elementId] = {
        property: property,
        value: value,
        tagName: element.tagName,
        className: element.className,
        id: element.id,
        textContent: element.textContent,
        timestamp: Date.now()
      };
      
      // Save to localStorage
      localStorage.setItem('inspectLock_data', JSON.stringify(changes));
      
      console.log('🔒 Inspect Lock: Saved change for element:', elementId);
      
    } catch (error) {
      console.error('🔒 Inspect Lock: Error saving element change:', error);
    }
  }
  
  // Generate a unique ID for an element
  function generateElementId(element) {
    if (element.id) {
      return `id_${element.id}`;
    }
    
    if (element.className) {
      const classes = element.className.split(' ').filter(c => c.length > 0);
      if (classes.length > 0) {
        return `class_${classes[0]}_${element.tagName}`;
      }
    }
    
    // Use text content hash as fallback
    const text = element.textContent.trim().substring(0, 50);
    return `text_${hashString(text)}_${element.tagName}`;
  }
  
  // Simple string hash function
  function hashString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(36);
  }
  
  // Check for existing changes to restore
  function checkForRestore() {
    try {
      const localData = localStorage.getItem('inspectLock_data');
      if (localData && isLocked) {
        const data = JSON.parse(localData);
        changes = data;
        console.log('🔒 Inspect Lock: Found saved changes, restoring...');
        restoreChanges();
      }
    } catch (error) {
      console.error('🔒 Inspect Lock: Error checking for restore:', error);
    }
  }
  
  // Restore saved changes
  function restoreChanges() {
    if (!changes || Object.keys(changes).length === 0) {
      console.log('🔒 Inspect Lock: No changes to restore');
      return;
    }
    
    console.log('🔒 Inspect Lock: Restoring changes...');
    
    let restoredCount = 0;
    
    Object.entries(changes).forEach(([elementId, change]) => {
      try {
        const element = findElementToRestore(change);
        if (element) {
          // Restore the change
          if (change.property === 'textContent') {
            element.textContent = change.value;
          } else if (change.property === 'innerHTML') {
            element.innerHTML = change.value;
          }
          
          restoredCount++;
          console.log('🔒 Inspect Lock: Restored element:', elementId);
        }
      } catch (error) {
        console.warn('🔒 Inspect Lock: Error restoring element:', error);
      }
    });
    
    console.log('🔒 Inspect Lock: Restored', restoredCount, 'out of', Object.keys(changes).length, 'changes');
  }
  
  // Find element to restore
  function findElementToRestore(change) {
    // Try to find by ID first
    if (change.id) {
      const element = document.getElementById(change.id);
      if (element) return element;
    }
    
    // Try to find by class
    if (change.className) {
      const classes = change.className.split(' ').filter(c => c.length > 0);
      for (const cls of classes) {
        const elements = document.querySelectorAll(`.${cls}`);
        if (elements.length === 1) {
          return elements[0];
        }
      }
    }
    
    // Try to find by text content
    if (change.textContent) {
      const element = findElementByText(change.textContent);
      if (element) return element;
    }
    
    return null;
  }
  
  // Find element by text content
  function findElementByText(text) {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );
    
    let node;
    while (node = walker.nextNode()) {
      if (node.textContent.trim() === text.trim()) {
        return node.parentElement;
      }
    }
    
    return null;
  }
  
  // Clear all saved changes
  function clearAllChanges() {
    try {
      localStorage.removeItem('inspectLock_data');
      changes = {};
      console.log('🔒 Inspect Lock: All changes cleared');
    } catch (error) {
      console.error('🔒 Inspect Lock: Error clearing changes:', error);
    }
  }
  
  // Public API for DevTools
  window.InspectLock = {
    save: () => {
      if (isLocked) {
        console.log('🔒 Inspect Lock: Manual save triggered');
        // Save current state
        localStorage.setItem('inspectLock_data', JSON.stringify(changes));
        console.log('🔒 Inspect Lock: Current state saved');
      } else {
        console.log('🔒 Inspect Lock: Lock is disabled. Enable it first.');
      }
    },
    
    status: () => {
      console.log('🔒 Inspect Lock Status:', {
        isLocked: isLocked,
        currentUrl: currentUrl,
        savedChanges: Object.keys(changes).length
      });
    },
    
    forceRestore: () => {
      console.log('🔒 Inspect Lock: Force restoring changes...');
      restoreChanges();
    },
    
    clearChanges: () => {
      clearAllChanges();
    }
  };
  
  // Set up change watcher after a delay
  setTimeout(setupChangeWatcher, 2000);
  
  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  
  console.log('🔒 Inspect Lock: Final version ready! Lock is DISABLED by default.');
  console.log('🔒 Use InspectLock.status() to check status');
  
})();

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const unique = arr => [...new Set(arr)];

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const unique = arr => [...new Set(arr)];

const sleep = ms => new Promise(res => setTimeout(res, ms));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const unique = arr => [...new Set(arr)];

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const sleep = ms => new Promise(res => setTimeout(res, ms));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const unique = arr => [...new Set(arr)];

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const unique = arr => [...new Set(arr)];

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const unique = arr => [...new Set(arr)];

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const sleep = ms => new Promise(res => setTimeout(res, ms));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const sleep = ms => new Promise(res => setTimeout(res, ms));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const unique = arr => [...new Set(arr)];

const sleep = ms => new Promise(res => setTimeout(res, ms));


const toCamelCase = (str) =>
  str.replace(/[-_](.)/g, (_, c) => c.toUpperCase());


const toKebabCase = (str) =>
  str.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();


const formatDate = (date, locale = 'en-US', options = {}) =>
  new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: 'short', day: 'numeric',
    ...options,
  }).format(new Date(date));


const range = (start, end, step = 1) => {
  const result = [];
  for (let i = start; i < end; i += step) result.push(i);
  return result;
};


const setNestedValue = (obj, path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((acc, key) => (acc[key] = acc[key] || {}), obj);
  target[last] = value;
  return obj;
};


const setNestedValue = (obj, path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((acc, key) => (acc[key] = acc[key] || {}), obj);
  target[last] = value;
  return obj;
};


const throttle = (fn, limit) => {
  let inThrottle;
  return (...args) => {
    if (!inThrottle) {
      fn(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
};


const compose = (...fns) => (value) => fns.reduceRight((v, fn) => fn(v), value);


const unique = (arr) => [...new Set(arr)];


async function fetchJSON(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  return res.json();
}


const formatCurrency = (amount, currency = 'USD', locale = 'en-US') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);


const deepClone = (obj) => JSON.parse(JSON.stringify(obj));


const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));


const memoize = (fn) => {
  const cache = new Map();
  return (...args) => {
    const key = JSON.stringify(args);
    if (cache.has(key)) return cache.get(key);
    const result = fn(...args);
    cache.set(key, result);
    return result;
  };
};


const generateId = (length = 8) =>
  Math.random().toString(36).substring(2, 2 + length);


const isValidEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);


const sleep = (ms) => new Promise((res) => setTimeout(res, ms));


const storage = {
  get: (key, fallback = null) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  remove: (key) => localStorage.removeItem(key),
};


const unique = (arr) => [...new Set(arr)];


class EventEmitter {
  constructor() { this._events = {}; }
  on(event, listener) {
    (this._events[event] = this._events[event] || []).push(listener);
    return this;
  }
  off(event, listener) {
    this._events[event] = (this._events[event] || []).filter(l => l !== listener);
    return this;
  }
  emit(event, ...args) {
    (this._events[event] || []).forEach(l => l(...args));
    return this;
  }
}


const capitalize = (str) =>
  str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();


const getNestedValue = (obj, path, fallback = undefined) =>
  path.split('.').reduce((acc, key) => acc?.[key], obj) ?? fallback;


const chunk = (arr, size) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  );


const throttle = (fn, limit) => {
  let inThrottle;
  return (...args) => {
    if (!inThrottle) {
      fn(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
};


const pipe = (...fns) => (value) => fns.reduce((v, fn) => fn(v), value);


const range = (start, end, step = 1) => {
  const result = [];
  for (let i = start; i < end; i += step) result.push(i);
  return result;
};
