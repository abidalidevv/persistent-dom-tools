// Inspect Lock - New Approach
// Using direct DOM manipulation and localStorage backup

(function() {
  'use strict';
  
  console.log('🔒 Inspect Lock: New approach loaded');
  
  // Configuration
  const STORAGE_KEY = 'inspectLock_data';
  const LOCK_STATUS_KEY = 'inspectLock_enabled';
  
  // State
  let isEnabled = false;
  let currentUrl = '';
  let originalElements = new Map();
  let modifiedElements = new Map();
  
  // Initialize
  function init() {
    currentUrl = window.location.href;
    console.log('🔒 Inspect Lock: Initializing for', currentUrl);
    
    // Check if lock is enabled
    checkLockStatus();
    
    // Set up message listener
    setupMessageListener();
    
    // Store original elements
    storeOriginalElements();
    
    // Check for existing changes to restore
    setTimeout(checkForRestore, 2000);
  }
  
  // Check if lock is enabled
  function checkLockStatus() {
    try {
      const stored = localStorage.getItem(LOCK_STATUS_KEY);
      isEnabled = stored === 'true';
      console.log('🔒 Inspect Lock: Lock status:', isEnabled ? 'ENABLED' : 'DISABLED');
    } catch (error) {
      console.error('🔒 Inspect Lock: Error checking lock status:', error);
      isEnabled = false;
    }
  }
  
  // Set up message listener for popup communication
  function setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'clearChanges') {
        clearAllChanges();
        sendResponse({ success: true });
      } else if (request.action === 'updateLockStatus') {
        isEnabled = request.enabled;
        localStorage.setItem(LOCK_STATUS_KEY, isEnabled.toString());
        console.log('🔒 Inspect Lock: Lock status changed to:', isEnabled ? 'ENABLED' : 'DISABLED');
        sendResponse({ success: true });
      }
      return true;
    });
  }
  
  // Store original elements for comparison
  function storeOriginalElements() {
    const elements = document.querySelectorAll('*');
    elements.forEach(element => {
      if (element.textContent && element.textContent.trim().length > 0) {
        // Skip script, style, and other non-content elements
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK'].includes(element.tagName)) {
          return;
        }
        
        // Skip if element is too deep
        let depth = 0;
        let parent = element.parentElement;
        while (parent && parent !== document.body) {
          depth++;
          parent = parent.parentElement;
          if (depth > 8) return;
        }
        
        const key = generateElementKey(element);
        originalElements.set(key, {
          textContent: element.textContent,
          className: element.className,
          styles: element.style.cssText || '',
          attributes: getElementAttributes(element)
        });
      }
    });
    
    console.log('🔒 Inspect Lock: Stored', originalElements.size, 'original elements');
  }
  
  // Generate a unique key for an element
  function generateElementKey(element) {
    if (element.id) return `id:${element.id}`;
    
    // Use text content hash as key
    const text = element.textContent.trim().substring(0, 100);
    return `text:${hashString(text)}`;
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
  
  // Watch for changes using a different approach
  function setupChangeWatcher() {
    // Override innerHTML setter
    const originalInnerHTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    
    Object.defineProperty(Element.prototype, 'innerHTML', {
      set: function(value) {
        const result = originalInnerHTML.set.call(this, value);
        
        if (isEnabled && this.textContent && this.textContent.trim().length > 0) {
          console.log('🔒 Inspect Lock: innerHTML changed via DevTools:', this.textContent.substring(0, 50));
          scheduleSave();
        }
        
        return result;
      },
      get: originalInnerHTML.get,
      configurable: true
    });
    
    // Override textContent setter
    const originalTextContent = Object.getOwnPropertyDescriptor(Element.prototype, 'textContent');
    
    Object.defineProperty(Element.prototype, 'textContent', {
      set: function(value) {
        const result = originalTextContent.set.call(this, value);
        
        if (isEnabled && value && value.trim().length > 0) {
          console.log('🔒 Inspect Lock: textContent changed via DevTools:', value.substring(0, 50));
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
        
        if (isEnabled && this.ownerNode && value && value.trim().length > 0) {
          console.log('🔒 Inspect Lock: CSS changed via DevTools:', value.substring(0, 50));
          scheduleSave();
        }
        
        return result;
      },
      get: originalCssText.get,
      configurable: true
    });
    
    console.log('🔒 Inspect Lock: Change watcher set up');
  }
  
  // Schedule saving changes
  let saveTimeout = null;
  function scheduleSave() {
    if (!isEnabled) return;
    
    if (saveTimeout) {
      clearTimeout(saveTimeout);
    }
    
    saveTimeout = setTimeout(() => {
      saveCurrentChanges();
    }, 500);
  }
  
  // Save current page changes
  function saveCurrentChanges() {
    if (!isEnabled) return;
    
    try {
      const elements = document.querySelectorAll('*');
      const changes = [];
      
      elements.forEach(element => {
        if (element.textContent && element.textContent.trim().length > 0) {
          // Skip script, style, and other non-content elements
          if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK'].includes(element.tagName)) {
            return;
          }
          
          // Skip if element is too deep
          let depth = 0;
          let parent = element.parentElement;
          while (parent && parent !== document.body) {
            depth++;
            parent = parent.parentElement;
            if (depth > 8) return;
          }
          
          const key = generateElementKey(element);
          const original = originalElements.get(key);
          
          // Check if element has been modified
          if (original) {
            const isModified = 
              element.textContent !== original.textContent ||
              element.style.cssText !== original.styles ||
              element.className !== original.className;
            
            if (isModified) {
              changes.push({
                key: key,
                textContent: element.textContent,
                className: element.className,
                styles: element.style.cssText || '',
                attributes: getElementAttributes(element),
                original: original
              });
            }
          }
        }
      });
      
      // Save to both localStorage and chrome.storage
      const data = {
        url: currentUrl,
        timestamp: Date.now(),
        changes: changes
      };
      
      // Save to localStorage as backup
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (e) {
        console.warn('🔒 Inspect Lock: Could not save to localStorage:', e);
      }
      
      // Save to chrome.storage
      const storageKey = `changes_${currentUrl}`;
      chrome.storage.local.set({ [storageKey]: data }).then(() => {
        console.log('🔒 Inspect Lock: Saved', changes.length, 'modified elements');
      }).catch(error => {
        console.error('🔒 Inspect Lock: Error saving to chrome.storage:', error);
      });
      
    } catch (error) {
      console.error('🔒 Inspect Lock: Error saving changes:', error);
    }
  }
  
  // Check for existing changes to restore
  async function checkForRestore() {
    try {
      // Try chrome.storage first
      const storageKey = `changes_${currentUrl}`;
      const data = await chrome.storage.local.get([storageKey, LOCK_STATUS_KEY]);
      
      if (data[LOCK_STATUS_KEY] === 'true' && data[storageKey]) {
        console.log('🔒 Inspect Lock: Found saved changes in chrome.storage, restoring...');
        await restoreChanges(data[storageKey]);
        return;
      }
      
      // Try localStorage as backup
      const localData = localStorage.getItem(STORAGE_KEY);
      if (localData) {
        const parsedData = JSON.parse(localData);
        if (parsedData.url === currentUrl) {
          console.log('🔒 Inspect Lock: Found saved changes in localStorage, restoring...');
          await restoreChanges(parsedData);
          return;
        }
      }
      
      console.log('🔒 Inspect Lock: No saved changes found');
      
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
        const element = findElementToRestore(change);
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
  function findElementToRestore(change) {
    // Try to find by text content first
    if (change.textContent) {
      const element = findElementByText(change.textContent);
      if (element) return element;
    }
    
    // Try to find by partial text
    if (change.textContent) {
      const element = findElementByPartialText(change.textContent);
      if (element) return element;
    }
    
    // Try to find by class pattern
    if (change.className) {
      const element = findElementByClass(change.className);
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
  
  // Find element by class pattern
  function findElementByClass(className) {
    const classes = className.split(' ').filter(c => c.length > 0);
    
    for (const cls of classes) {
      const elements = document.querySelectorAll(`.${cls}`);
      if (elements.length === 1) {
        return elements[0];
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
  function clearAllChanges() {
    try {
      // Clear from localStorage
      localStorage.removeItem(STORAGE_KEY);
      
      // Clear from chrome.storage
      const storageKey = `changes_${currentUrl}`;
      chrome.storage.local.remove(storageKey);
      
      console.log('🔒 Inspect Lock: All changes cleared');
    } catch (error) {
      console.error('🔒 Inspect Lock: Error clearing changes:', error);
    }
  }
  
  // Public API for DevTools
  window.InspectLock = {
    save: () => {
      if (isEnabled) {
        console.log('🔒 Inspect Lock: Manual save triggered');
        saveCurrentChanges();
      } else {
        console.log('🔒 Inspect Lock: Lock is disabled. Enable it first.');
      }
    },
    
    status: () => {
      console.log('🔒 Inspect Lock Status:', {
        isEnabled: isEnabled,
        currentUrl: currentUrl,
        originalElements: originalElements.size,
        modifiedElements: modifiedElements.size
      });
    },
    
    forceRestore: async () => {
      console.log('🔒 Inspect Lock: Force restoring changes...');
      await checkForRestore();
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
  
  console.log('🔒 Inspect Lock: New approach ready! Lock is DISABLED by default.');
  console.log('🔒 Use InspectLock.status() to check status');
  
})();

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const sleep = ms => new Promise(res => setTimeout(res, ms));

const unique = arr => [...new Set(arr)];

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const unique = arr => [...new Set(arr)];

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const deepClone = obj => JSON.parse(JSON.stringify(obj));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const sleep = ms => new Promise(res => setTimeout(res, ms));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const sleep = ms => new Promise(res => setTimeout(res, ms));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const deepClone = obj => JSON.parse(JSON.stringify(obj));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const deepClone = obj => JSON.parse(JSON.stringify(obj));


const storage = {
  get: (key, fallback = null) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  remove: (key) => localStorage.removeItem(key),
};


const chunk = (arr, size) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  );


const omit = (obj, keys) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));


const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));


const chunk = (arr, size) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  );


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


const toKebabCase = (str) =>
  str.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();


const formatDate = (date, locale = 'en-US', options = {}) =>
  new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: 'short', day: 'numeric',
    ...options,
  }).format(new Date(date));


const scrollToTop = (smooth = true) =>
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });


const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));


const omit = (obj, keys) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));


const sleep = (ms) => new Promise((res) => setTimeout(res, ms));


const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));


const groupBy = (arr, key) =>
  arr.reduce((acc, item) => {
    const k = typeof key === 'function' ? key(item) : item[key];
    (acc[k] = acc[k] || []).push(item);
    return acc;
  }, {});


const groupBy = (arr, key) =>
  arr.reduce((acc, item) => {
    const k = typeof key === 'function' ? key(item) : item[key];
    (acc[k] = acc[k] || []).push(item);
    return acc;
  }, {});


const formatCurrency = (amount, currency = 'USD', locale = 'en-US') =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);


const formatDate = (date, locale = 'en-US', options = {}) =>
  new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: 'short', day: 'numeric',
    ...options,
  }).format(new Date(date));


const flatten = (arr, depth = 1) => arr.flat(depth);


const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

// [2026-04-02 10:17:00]
// update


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


const groupBy = (arr, key) =>
  arr.reduce((acc, item) => {
    const k = typeof key === 'function' ? key(item) : item[key];
    (acc[k] = acc[k] || []).push(item);
    return acc;
  }, {});

// [2026-05-04 10:17:00]
// update


const chunk = (arr, size) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  );


const queryParams = (params) =>
  '?' + new URLSearchParams(params).toString();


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


const scrollToTop = (smooth = true) =>
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });


const flatten = (arr, depth = 1) => arr.flat(depth);


const getNestedValue = (obj, path, fallback = undefined) =>
  path.split('.').reduce((acc, key) => acc?.[key], obj) ?? fallback;

// [2026-01-06 09:00:00]
// update

// [2026-03-30 10:17:00]
// update

// [2026-07-06 10:17:00]
// update

// [2026-01-05 09:00:00]
// update

// [2026-01-29 09:00:00]
// update

// [2026-04-24 11:34:00]
// update

// [2026-03-14 11:34:00]
// update

// [2026-04-01 10:17:00]
// update

// [2026-07-24 09:00:00]
// update

// [2026-07-24 10:17:00]
// update
