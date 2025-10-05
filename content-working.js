// Inspect Lock - Working Version
// Only saves changes when user explicitly enables the lock

(function() {
  'use strict';
  
  console.log('🔒 Inspect Lock: Working version loaded');
  
  // State
  let isLockEnabled = false;
  let currentUrl = '';
  let saveTimeout = null;
  let savedChanges = null;
  
  // Initialize
  function init() {
    currentUrl = window.location.href;
    console.log('🔒 Inspect Lock: Initializing for', currentUrl);
    
    // Check if lock is enabled
    checkLockStatus();
    
    // Set up message listener
    setupMessageListener();
    
    // Check for existing changes to restore
    setTimeout(checkForRestore, 3000);
  }
  
  // Check if lock is enabled
  async function checkLockStatus() {
    try {
      const data = await chrome.storage.local.get(['lockEnabled']);
      isLockEnabled = data.lockEnabled === true; // Only true if explicitly set to true
      console.log('🔒 Inspect Lock: Lock status:', isLockEnabled ? 'ENABLED' : 'DISABLED');
    } catch (error) {
      console.error('🔒 Inspect Lock: Error checking lock status:', error);
      isLockEnabled = false;
    }
  }
  
  // Set up message listener for popup communication
  function setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'clearChanges') {
        clearAllChanges();
        sendResponse({ success: true });
      } else if (request.action === 'updateLockStatus') {
        isLockEnabled = request.enabled;
        console.log('🔒 Inspect Lock: Lock status changed to:', isLockEnabled ? 'ENABLED' : 'DISABLED');
        sendResponse({ success: true });
      }
      return true;
    });
  }
  
  // Watch for DevTools modifications
  function setupDevToolsWatcher() {
    // Override textContent setter
    const originalTextContent = Object.getOwnPropertyDescriptor(Element.prototype, 'textContent');
    
    Object.defineProperty(Element.prototype, 'textContent', {
      set: function(value) {
        const result = originalTextContent.set.call(this, value);
        
        if (isLockEnabled && this.textContent && this.textContent.trim().length > 0) {
          console.log('🔒 Inspect Lock: Text content changed via DevTools:', this.textContent);
          scheduleSave();
        }
        
        return result;
      },
      get: originalTextContent.get,
      configurable: true
    });
    
    // Override style.cssText setter
    const originalCssText = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'cssText');
    
    Object.defineProperty(CSSStyleDeclaration.prototype, 'cssText', {
      set: function(value) {
        const result = originalCssText.set.call(this, value);
        
        if (isLockEnabled && this.ownerNode && value && value.trim().length > 0) {
          console.log('🔒 Inspect Lock: Style changed via DevTools:', value);
          scheduleSave();
        }
        
        return result;
      },
      get: originalCssText.get,
      configurable: true
    });
    
    console.log('🔒 Inspect Lock: DevTools watcher set up');
  }
  
  // Schedule saving changes
  function scheduleSave() {
    if (!isLockEnabled) return;
    
    if (saveTimeout) {
      clearTimeout(saveTimeout);
    }
    
    saveTimeout = setTimeout(() => {
      saveCurrentChanges();
    }, 1000);
  }
  
  // Save current page changes
  async function saveCurrentChanges() {
    if (!isLockEnabled) return;
    
    try {
      // Get all elements with text content
      const elements = document.querySelectorAll('*');
      const changes = [];
      
      elements.forEach(element => {
        if (element.textContent && element.textContent.trim().length > 0) {
          // Skip script, style, and other non-content elements
          if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK'].includes(element.tagName)) {
            return;
          }
          
          // Skip if element is too deep (likely dynamic content)
          let depth = 0;
          let parent = element.parentElement;
          while (parent && parent !== document.body) {
            depth++;
            parent = parent.parentElement;
            if (depth > 8) return; // Too deep
          }
          
          // Create a simple selector
          const selector = createSimpleSelector(element);
          
          changes.push({
            selector: selector,
            textContent: element.textContent,
            className: element.className,
            styles: element.style.cssText || '',
            attributes: getElementAttributes(element)
          });
        }
      });
      
      // Save to storage
      const storageKey = `changes_${currentUrl}`;
      const data = {
        url: currentUrl,
        timestamp: Date.now(),
        changes: changes
      };
      
      await chrome.storage.local.set({ [storageKey]: data });
      console.log('🔒 Inspect Lock: Saved', changes.length, 'elements');
      
    } catch (error) {
      console.error('🔒 Inspect Lock: Error saving changes:', error);
    }
  }
  
  // Create a simple selector for an element
  function createSimpleSelector(element) {
    if (element.id) {
      return `#${element.id}`;
    }
    
    if (element.className) {
      const classes = element.className.split(' ').filter(c => c.length > 0);
      if (classes.length > 0) {
        return `${element.tagName.toLowerCase()}.${classes[0]}`;
      }
    }
    
    return element.tagName.toLowerCase();
  }
  
  // Get element attributes (excluding style)
  function getElementAttributes(element) {
    const attrs = {};
    for (let attr of element.attributes) {
      if (attr.name !== 'style') {
        attrs[attr.name] = attr.value;
      }
    }
    return attrs;
  }
  
  // Check for existing changes to restore
  async function checkForRestore() {
    try {
      const storageKey = `changes_${currentUrl}`;
      const data = await chrome.storage.local.get([storageKey, 'lockEnabled']);
      
      if (data.lockEnabled === true && data[storageKey]) {
        console.log('🔒 Inspect Lock: Found saved changes, restoring...');
        savedChanges = data[storageKey];
        await restoreChanges(savedChanges);
      }
    } catch (error) {
      console.error('🔒 Inspect Lock: Error checking for restore:', error);
    }
  }
  
  // Restore saved changes
  async function restoreChanges(data) {
    if (!data.changes || data.changes.length === 0) {
      console.log('🔒 Inspect Lock: No changes to restore');
      return;
    }
    
    console.log('🔒 Inspect Lock: Restoring', data.changes.length, 'changes');
    
    // Wait for page to be ready
    await waitForPageReady();
    
    let restoredCount = 0;
    
    data.changes.forEach(change => {
      try {
        const element = findElement(change);
        if (element) {
          applyChange(element, change);
          restoredCount++;
        }
      } catch (error) {
        console.warn('🔒 Inspect Lock: Error restoring element:', error);
      }
    });
    
    console.log('🔒 Inspect Lock: Restored', restoredCount, 'out of', data.changes.length, 'changes');
  }
  
  // Wait for page to be ready
  function waitForPageReady() {
    return new Promise((resolve) => {
      const checkReady = () => {
        // Check if main content is loaded
        const hasContent = document.body.children.length > 3;
        const hasText = document.body.textContent.length > 500;
        
        if (hasContent && hasText) {
          resolve();
        } else {
          setTimeout(checkReady, 500);
        }
      };
      
      checkReady();
    });
  }
  
  // Find element to restore
  function findElement(change) {
    // Try the saved selector first
    if (change.selector) {
      const element = document.querySelector(change.selector);
      if (element) return element;
    }
    
    // Try to find by text content
    if (change.textContent) {
      const element = findElementByText(change.textContent);
      if (element) return element;
    }
    
    // Try to find by partial text
    if (change.textContent) {
      const element = findElementByPartialText(change.textContent);
      if (element) return element;
    }
    
    return null;
  }
  
  // Find element by exact text content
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
  
  // Find element by partial text content
  function findElementByPartialText(text) {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );
    
    let node;
    while (node = walker.nextNode()) {
      if (node.textContent.includes(text)) {
        return node.parentElement;
      }
    }
    
    return null;
  }
  
  // Apply change to element
  function applyChange(element, change) {
    // Restore text content
    if (change.textContent && element.textContent !== change.textContent) {
      element.textContent = change.textContent;
    }
    
    // Restore styles
    if (change.styles) {
      element.style.cssText = change.styles;
    }
    
    // Restore attributes
    if (change.attributes) {
      Object.entries(change.attributes).forEach(([name, value]) => {
        if (name !== 'data-inspect-lock') {
          element.setAttribute(name, value);
        }
      });
    }
    
    // Mark as restored
    element.setAttribute('data-inspect-lock-restored', 'true');
  }
  
  // Clear all saved changes
  async function clearAllChanges() {
    try {
      const storageKey = `changes_${currentUrl}`;
      await chrome.storage.local.remove(storageKey);
      savedChanges = null;
      console.log('🔒 Inspect Lock: All changes cleared');
    } catch (error) {
      console.error('🔒 Inspect Lock: Error clearing changes:', error);
    }
  }
  
  // Public API for DevTools
  window.InspectLock = {
    save: () => {
      if (isLockEnabled) {
        console.log('🔒 Inspect Lock: Manual save triggered');
        saveCurrentChanges();
      } else {
        console.log('🔒 Inspect Lock: Lock is disabled. Enable it first.');
      }
    },
    
    status: () => {
      console.log('🔒 Inspect Lock Status:', {
        isLockEnabled: isLockEnabled,
        currentUrl: currentUrl,
        hasSavedChanges: savedChanges !== null
      });
    },
    
    forceRestore: async () => {
      if (savedChanges) {
        console.log('🔒 Inspect Lock: Force restoring changes...');
        await restoreChanges(savedChanges);
      } else {
        console.log('🔒 Inspect Lock: No saved changes found');
      }
    },
    
    clearChanges: async () => {
      await clearAllChanges();
    }
  };
  
  // Set up DevTools watcher after a delay
  setTimeout(setupDevToolsWatcher, 2000);
  
  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  
  console.log('🔒 Inspect Lock: Working version ready! Lock is DISABLED by default.');
  console.log('🔒 Use InspectLock.status() to check status');
  
})();

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const unique = arr => [...new Set(arr)];

const deepClone = obj => JSON.parse(JSON.stringify(obj));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const sleep = ms => new Promise(res => setTimeout(res, ms));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const unique = arr => [...new Set(arr)];

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const unique = arr => [...new Set(arr)];

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const sleep = ms => new Promise(res => setTimeout(res, ms));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const unique = arr => [...new Set(arr)];

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const unique = arr => [...new Set(arr)];

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const sleep = ms => new Promise(res => setTimeout(res, ms));

const unique = arr => [...new Set(arr)];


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


const setNestedValue = (obj, path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((acc, key) => (acc[key] = acc[key] || {}), obj);
  target[last] = value;
  return obj;
};


const formatDate = (date, locale = 'en-US', options = {}) =>
  new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: 'short', day: 'numeric',
    ...options,
  }).format(new Date(date));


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


const unique = (arr) => [...new Set(arr)];


const scrollToTop = (smooth = true) =>
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });


const pipe = (...fns) => (value) => fns.reduce((v, fn) => fn(v), value);


const groupBy = (arr, key) =>
  arr.reduce((acc, item) => {
    const k = typeof key === 'function' ? key(item) : item[key];
    (acc[k] = acc[k] || []).push(item);
    return acc;
  }, {});


const storage = {
  get: (key, fallback = null) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  remove: (key) => localStorage.removeItem(key),
};


const parseQueryString = (search = window.location.search) =>
  Object.fromEntries(new URLSearchParams(search));


const generateId = (length = 8) =>
  Math.random().toString(36).substring(2, 2 + length);


const storage = {
  get: (key, fallback = null) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  remove: (key) => localStorage.removeItem(key),
};


const parseQueryString = (search = window.location.search) =>
  Object.fromEntries(new URLSearchParams(search));


const range = (start, end, step = 1) => {
  const result = [];
  for (let i = start; i < end; i += step) result.push(i);
  return result;
};
