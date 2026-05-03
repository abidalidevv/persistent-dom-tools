// Inspect Lock - Simple & Reliable Content Script
// This version uses a completely different approach for better reliability

(function() {
  'use strict';
  
  console.log('🔒 Inspect Lock: Simple version loaded');
  
  // Configuration
  const CONFIG = {
    saveDelay: 500,        // Save changes after 500ms of no activity
    maxRetries: 5,         // Maximum attempts to restore an element
    retryDelay: 1000,      // Wait 1 second between retry attempts
    storageKey: 'inspectLock_changes'
  };
  
  // State management
  let state = {
    isLocked: true,        // Default to locked
    currentUrl: null,
    saveTimer: null,
    changes: new Map(),    // Store changes in memory first
    originalContent: new Map() // Store original content for comparison
  };
  
  // Initialize the extension
  function init() {
    state.currentUrl = getCurrentUrl();
    console.log('🔒 Inspect Lock: Initializing for', state.currentUrl);
    
    // Check lock status
    checkLockStatus();
    
    // Set up observers
    setupObservers();
    
    // Check for existing changes to restore
    setTimeout(checkForRestore, 2000);
  }
  
  // Get current URL (normalized)
  function getCurrentUrl() {
    const url = new URL(window.location.href);
    return `${url.protocol}//${url.host}${url.pathname}`;
  }
  
  // Check if lock is enabled
  async function checkLockStatus() {
    try {
      const data = await chrome.storage.local.get(['lockEnabled']);
      state.isLocked = data.lockEnabled !== false;
      console.log('🔒 Inspect Lock: Lock status:', state.isLocked ? 'ENABLED' : 'DISABLED');
    } catch (error) {
      console.error('🔒 Inspect Lock: Error checking lock status:', error);
      state.isLocked = false;
    }
  }
  
  // Set up all observers
  function setupObservers() {
    // 1. Watch for DOM changes (text content, attributes)
    setupDOMObserver();
    
    // 2. Watch for style changes specifically
    setupStyleObserver();
    
    // 3. Watch for DevTools modifications
    setupDevToolsObserver();
    
    // 4. Listen for storage changes
    setupStorageListener();
  }
  
  // Watch for DOM changes
  function setupDOMObserver() {
    const observer = new MutationObserver((mutations) => {
      if (!state.isLocked) return;
      
      let hasChanges = false;
      
      mutations.forEach(mutation => {
        if (mutation.type === 'characterData' || mutation.type === 'attributes') {
          const element = mutation.target.nodeType === Node.TEXT_NODE ? 
                         mutation.target.parentElement : mutation.target;
          
          if (element && isValidElement(element)) {
            hasChanges = true;
            trackElementChange(element);
          }
        }
      });
      
      if (hasChanges) {
        scheduleSave();
      }
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true
    });
    
    console.log('🔒 Inspect Lock: DOM observer set up');
  }
  
  // Watch for style changes (DevTools modifications)
  function setupStyleObserver() {
    const styleObserver = new MutationObserver((mutations) => {
      if (!state.isLocked) return;
      
      mutations.forEach(mutation => {
        if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
          const element = mutation.target;
          if (isValidElement(element)) {
            console.log('🔒 Inspect Lock: Style change detected on', element.tagName);
            trackElementChange(element);
            scheduleSave();
          }
        }
      });
    });
    
    styleObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['style'],
      subtree: true
    });
    
    console.log('🔒 Inspect Lock: Style observer set up');
  }
  
  // Watch for DevTools modifications
  function setupDevToolsObserver() {
    // Override common DevTools modification methods
    const originalSetAttribute = Element.prototype.setAttribute;
    const originalSetProperty = CSSStyleDeclaration.prototype.setProperty;
    
    Element.prototype.setAttribute = function(name, value) {
      const result = originalSetAttribute.call(this, name, value);
      if (state.isLocked && isValidElement(this)) {
        console.log('🔒 Inspect Lock: Attribute change via DevTools:', name, value);
        trackElementChange(this);
        scheduleSave();
      }
      return result;
    };
    
    CSSStyleDeclaration.prototype.setProperty = function(property, value, priority) {
      const result = originalSetProperty.call(this, property, value, priority);
      if (state.isLocked && this.ownerNode && isValidElement(this.ownerNode)) {
        console.log('🔒 Inspect Lock: CSS property change via DevTools:', property, value);
        trackElementChange(this.ownerNode);
        scheduleSave();
      }
      return result;
    };
    
    console.log('🔒 Inspect Lock: DevTools observer set up');
  }
  
  // Listen for storage changes
  function setupStorageListener() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'local' && changes.lockEnabled) {
        state.isLocked = changes.lockEnabled.newValue !== false;
        console.log('🔒 Inspect Lock: Lock status changed to:', state.isLocked ? 'ENABLED' : 'DISABLED');
      }
    });
  }
  
  // Check if element is worth tracking
  function isValidElement(element) {
    if (!element || !element.tagName) return false;
    
    // Skip script, style, and other non-content elements
    const skipTags = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK'];
    if (skipTags.includes(element.tagName)) return false;
    
    // Skip if element has no meaningful content
    if (!element.textContent || element.textContent.trim().length < 2) return false;
    
    // Skip if element is too deep in the DOM (likely dynamic content)
    let depth = 0;
    let parent = element.parentElement;
    while (parent && parent !== document.body) {
      depth++;
      parent = parent.parentElement;
      if (depth > 10) return false; // Too deep
    }
    
    return true;
  }
  
  // Track changes to an element
  function trackElementChange(element) {
    const key = generateElementKey(element);
    
    // Store original content if not already stored
    if (!state.originalContent.has(key)) {
      state.originalContent.set(key, {
        textContent: element.textContent,
        className: element.className,
        attributes: getElementAttributes(element)
      });
    }
    
    // Store current state
    state.changes.set(key, {
      textContent: element.textContent,
      className: element.className,
      attributes: getElementAttributes(element),
      styles: element.style.cssText,
      timestamp: Date.now(),
      selector: generateSelector(element)
    });
    
    console.log('🔒 Inspect Lock: Tracking change for element:', key);
  }
  
  // Generate a unique key for an element
  function generateElementKey(element) {
    // Try to use a stable identifier
    if (element.id) return `id:${element.id}`;
    if (element.getAttribute('data-testid')) return `testid:${element.getAttribute('data-testid')}`;
    if (element.getAttribute('aria-label')) return `aria:${element.getAttribute('aria-label')}`;
    
    // Fallback to text content hash
    const text = element.textContent.trim().substring(0, 50);
    return `text:${hashString(text)}`;
  }
  
  // Generate a CSS selector for an element
  function generateSelector(element) {
    if (element.id) return `#${element.id}`;
    
    let path = [];
    let current = element;
    let depth = 0;
    
    while (current && current !== document.body && depth < 5) {
      let selector = current.tagName.toLowerCase();
      
      if (current.className) {
        const classes = current.className.split(' ').filter(c => c.length > 0);
        if (classes.length > 0) {
          selector += `.${classes[0]}`;
        }
      }
      
      path.unshift(selector);
      current = current.parentElement;
      depth++;
    }
    
    return path.join(' > ');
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
  
  // Simple string hash function
  function hashString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36);
  }
  
  // Schedule saving changes
  function scheduleSave() {
    if (state.saveTimer) {
      clearTimeout(state.saveTimer);
    }
    
    state.saveTimer = setTimeout(() => {
      saveChanges();
    }, CONFIG.saveDelay);
  }
  
  // Save changes to storage
  async function saveChanges() {
    if (state.changes.size === 0) return;
    
    try {
      const storageData = {
        url: state.currentUrl,
        timestamp: Date.now(),
        changes: Array.from(state.changes.entries()),
        originalContent: Array.from(state.originalContent.entries())
      };
      
      const key = `${CONFIG.storageKey}_${state.currentUrl}`;
      await chrome.storage.local.set({ [key]: storageData });
      
      console.log('🔒 Inspect Lock: Saved', state.changes.size, 'changes');
      
      // Clear the changes map after saving
      state.changes.clear();
      
    } catch (error) {
      console.error('🔒 Inspect Lock: Error saving changes:', error);
    }
  }
  
  // Check for existing changes to restore
  async function checkForRestore() {
    try {
      const key = `${CONFIG.storageKey}_${state.currentUrl}`;
      const data = await chrome.storage.local.get([key, 'lockEnabled']);
      
      if (data.lockEnabled !== false && data[key]) {
        console.log('🔒 Inspect Lock: Found saved changes, restoring...');
        await restoreChanges(data[key]);
      }
    } catch (error) {
      console.error('🔒 Inspect Lock: Error checking for restore:', error);
    }
  }
  
  // Restore saved changes
  async function restoreChanges(savedData) {
    if (!savedData.changes || savedData.changes.length === 0) {
      console.log('🔒 Inspect Lock: No changes to restore');
      return;
    }
    
    console.log('🔒 Inspect Lock: Restoring', savedData.changes.length, 'changes');
    
    // Wait for page to be fully loaded
    await waitForPageReady();
    
    // Restore each change
    for (const [key, change] of savedData.changes) {
      await restoreElementChange(key, change);
    }
    
    console.log('🔒 Inspect Lock: Restoration completed');
  }
  
  // Wait for page to be ready
  function waitForPageReady() {
    return new Promise((resolve) => {
      const checkReady = () => {
        // Check if main content is loaded
        const hasContent = document.body.children.length > 5;
        const hasText = document.body.textContent.length > 1000;
        
        if (hasContent && hasText) {
          resolve();
        } else {
          setTimeout(checkReady, 500);
        }
      };
      
      checkReady();
    });
  }
  
  // Restore a single element change
  async function restoreElementChange(key, change) {
    let element = null;
    let attempts = 0;
    
    while (!element && attempts < CONFIG.maxRetries) {
      element = findElementToRestore(change);
      
      if (!element) {
        attempts++;
        console.log(`🔒 Inspect Lock: Attempt ${attempts}/${CONFIG.maxRetries} to find element for:`, change.textContent);
        await new Promise(resolve => setTimeout(resolve, CONFIG.retryDelay));
      }
    }
    
    if (element) {
      applyChange(element, change);
      console.log('🔒 Inspect Lock: Restored element:', change.textContent);
    } else {
      console.warn('🔒 Inspect Lock: Failed to restore element:', change.textContent);
    }
  }
  
  // Find element to restore
  function findElementToRestore(change) {
    // Try multiple strategies to find the element
    
    // 1. Try the saved selector
    if (change.selector) {
      const element = document.querySelector(change.selector);
      if (element) return element;
    }
    
    // 2. Try to find by text content
    if (change.textContent) {
      const element = findElementByText(change.textContent);
      if (element) return element;
    }
    
    // 3. Try to find by partial text
    if (change.textContent) {
      const element = findElementByPartialText(change.textContent);
      if (element) return element;
    }
    
    // 4. Try to find by class pattern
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
  
  // Public API for DevTools
  window.InspectLock = {
    save: () => {
      console.log('🔒 Inspect Lock: Manual save triggered');
      saveChanges();
    },
    
    status: () => {
      console.log('🔒 Inspect Lock Status:', {
        isLocked: state.isLocked,
        currentUrl: state.currentUrl,
        pendingChanges: state.changes.size,
        originalContent: state.originalContent.size
      });
    },
    
    forceRestore: async () => {
      console.log('🔒 Inspect Lock: Force restoring changes...');
      const key = `${CONFIG.storageKey}_${state.currentUrl}`;
      const data = await chrome.storage.local.get([key]);
      if (data[key]) {
        await restoreChanges(data[key]);
      } else {
        console.log('🔒 Inspect Lock: No saved changes found');
      }
    },
    
    clearChanges: async () => {
      console.log('🔒 Inspect Lock: Clearing saved changes...');
      const key = `${CONFIG.storageKey}_${state.currentUrl}`;
      await chrome.storage.local.remove(key);
      state.changes.clear();
      state.originalContent.clear();
      console.log('🔒 Inspect Lock: Changes cleared');
    }
  };
  
  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'clearChanges') {
      window.InspectLock.clearChanges();
      sendResponse({ success: true });
    } else if (request.action === 'updateLockStatus') {
      state.isLocked = request.enabled;
      sendResponse({ success: true });
    }
    return true;
  });
  
  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  
  console.log('🔒 Inspect Lock: Simple version ready! Use InspectLock.save() to manually save changes');
  
})();

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const unique = arr => [...new Set(arr)];

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const unique = arr => [...new Set(arr)];

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const unique = arr => [...new Set(arr)];

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const unique = arr => [...new Set(arr)];

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const sleep = ms => new Promise(res => setTimeout(res, ms));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const unique = arr => [...new Set(arr)];

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const unique = arr => [...new Set(arr)];

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const sleep = ms => new Promise(res => setTimeout(res, ms));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const unique = arr => [...new Set(arr)];

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));


const debounce = (fn, delay) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
};


const parseQueryString = (search = window.location.search) =>
  Object.fromEntries(new URLSearchParams(search));


const generateId = (length = 8) =>
  Math.random().toString(36).substring(2, 2 + length);


const compose = (...fns) => (value) => fns.reduceRight((v, fn) => fn(v), value);


const setNestedValue = (obj, path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((acc, key) => (acc[key] = acc[key] || {}), obj);
  target[last] = value;
  return obj;
};


const pipe = (...fns) => (value) => fns.reduce((v, fn) => fn(v), value);


const clamp = (val, min, max) => Math.min(Math.max(val, min), max);


const flatten = (arr, depth = 1) => arr.flat(depth);


const pipe = (...fns) => (value) => fns.reduce((v, fn) => fn(v), value);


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


const flatten = (arr, depth = 1) => arr.flat(depth);


const deepClone = (obj) => JSON.parse(JSON.stringify(obj));


const getNestedValue = (obj, path, fallback = undefined) =>
  path.split('.').reduce((acc, key) => acc?.[key], obj) ?? fallback;

// [2026-01-22 09:00:00]
// update


const queryParams = (params) =>
  '?' + new URLSearchParams(params).toString();

// [2026-05-09 09:00:00]
// update

// [2026-05-09 11:34:00]
// update


const storage = {
  get: (key, fallback = null) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  remove: (key) => localStorage.removeItem(key),
};

// [2026-06-18 10:17:00]
// update


const sleep = (ms) => new Promise((res) => setTimeout(res, ms));


const debounce = (fn, delay) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
};


const clamp = (val, min, max) => Math.min(Math.max(val, min), max);


const parseQueryString = (search = window.location.search) =>
  Object.fromEntries(new URLSearchParams(search));

// [2026-04-22 11:34:00]
// update

// [2026-04-23 10:17:00]
// update

// [2026-05-09 10:17:00]
// update

// [2026-03-16 09:00:00]
// update

// [2026-04-21 10:17:00]
// update

// [2026-04-24 09:00:00]
// update

// [2026-04-24 10:17:00]
// update

// [2026-05-20 09:00:00]
// update

// [2026-05-22 09:00:00]
// update

// [2026-06-17 11:34:00]
// update

// [2026-03-09 10:17:00]
// update

// [2026-03-09 11:34:00]
// update

// [2026-04-01 09:00:00]
// update

// [2026-04-24 09:00:00]
// update

// [2026-05-03 09:00:00]
// update
