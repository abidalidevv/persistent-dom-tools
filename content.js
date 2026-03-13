// Inspect Lock - Content Script
// Handles DOM observation, saving, and restoration of changes

class InspectLock {
  constructor() {
    this.observer = null;
    this.isLocked = false;
    this.currentUrl = null;
    this.saveTimeout = null;
    this.init();
  }

  async init() {
    // Get current URL and check lock status
    this.currentUrl = this.getNormalizedUrl();
    await this.checkLockStatus();
    
    // Set up mutation observer
    this.setupObserver();
    
    // Check if we need to restore changes
    await this.checkForRestore();
  }

  getNormalizedUrl() {
    // Normalize URL to avoid storage key issues
    const url = new URL(window.location.href);
    return `${url.protocol}//${url.host}${url.pathname}`;
  }

  async checkLockStatus() {
    try {
      const data = await chrome.storage.local.get(['lockEnabled']);
      this.isLocked = data.lockEnabled !== false; // Default to true
    } catch (error) {
      console.error('Inspect Lock: Error checking lock status:', error);
      this.isLocked = false;
    }
  }

  setupObserver() {
    // Create mutation observer to watch for DOM changes
    this.observer = new MutationObserver((mutations) => {
      if (this.isLocked) {
        // Check if these are meaningful changes (not just YouTube's dynamic updates)
        if (this.hasMeaningfulChanges(mutations)) {
          console.log('Inspect Lock: Meaningful changes detected, saving...');
          this.debouncedSave();
        }
      }
    });

    // Start observing
    this.observer.observe(document.documentElement, {
      childList: true,
      attributes: true,
      subtree: true,
      characterData: true
    });

    // Also listen for DevTools modifications
    this.setupDevToolsListener();
  }

  hasMeaningfulChanges(mutations) {
    // Filter out YouTube's automatic updates and focus on user modifications
    return mutations.some(mutation => {
      // Skip if it's just YouTube updating view counts automatically
      if (mutation.type === 'characterData' && mutation.target.parentElement) {
        const parent = mutation.target.parentElement;
        if (parent.closest('ytd-video-view-count-renderer')) {
          // Only count this if it's not the original YouTube content
          return false;
        }
      }
      
      // Count attribute changes (like style modifications)
      if (mutation.type === 'attributes') {
        return true;
      }
      
      // Count text content changes
      if (mutation.type === 'characterData') {
        return true;
      }
      
      return false;
    });
  }

  setupDevToolsListener() {
    // Listen for DevTools modifications by watching for style changes
    const styleObserver = new MutationObserver((mutations) => {
      if (this.isLocked) {
        mutations.forEach(mutation => {
          if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
            console.log('Inspect Lock: Style change detected via DevTools');
            this.debouncedSave();
          }
        });
      }
    });

    // Watch for style attribute changes on all elements
    styleObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style'],
      subtree: true
    });
  }

  debouncedSave() {
    clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => {
      this.saveChanges();
    }, 1000);
  }

  // Manual save method that can be called from DevTools
  manualSave() {
    console.log('Inspect Lock: Manual save triggered');
    this.saveChanges();
  }

  async saveChanges() {
    try {
      // Create a snapshot of the current DOM state
      const snapshot = this.createSnapshot();
      
      // Save to storage
      const storageKey = `changes_${this.currentUrl}`;
      await chrome.storage.local.set({ [storageKey]: snapshot });
      
      console.log('Inspect Lock: Changes saved successfully');
    } catch (error) {
      console.error('Inspect Lock: Error saving changes:', error);
    }
  }

  createSnapshot() {
    // Create a comprehensive snapshot including:
    // 1. Modified HTML elements
    // 2. CSS changes
    // 3. Timestamp
    // 4. Specific element changes for better restoration
    
    const snapshot = {
      timestamp: Date.now(),
      url: this.currentUrl,
      html: document.documentElement.outerHTML,
      cssChanges: this.extractCSSChanges(),
      modifiedElements: this.getModifiedElements(),
      elementChanges: this.getElementChanges()
    };

    return snapshot;
  }

  getElementChanges() {
    // Get specific changes to important elements (like view counts on YouTube)
    const changes = [];
    
    // Look for common YouTube elements that users might modify
    const youtubeSelectors = [
      'span[class*="view-count"]',
      'span[class*="view"]',
      'span[class*="count"]',
      'div[class*="view"]',
      'div[class*="count"]',
      'ytd-video-view-count-renderer',
      '[aria-label*="view"]',
      '[aria-label*="count"]',
      // More specific YouTube selectors
      'ytd-video-view-count-renderer span',
      'ytd-video-view-count-renderer div',
      'span[class*="ytd-video-view-count"]',
      'div[class*="ytd-video-view-count"]'
    ];
    
    // First, get all elements that have been modified via DevTools
    const modifiedElements = this.getDevToolsModifiedElements();
    changes.push(...modifiedElements);
    
    // Then get YouTube-specific elements
    youtubeSelectors.forEach(selector => {
      try {
        const elements = document.querySelectorAll(selector);
        elements.forEach(element => {
          if (element.textContent && element.textContent.trim()) {
            // Create a more robust selector for YouTube elements
            const robustSelector = this.createRobustSelector(element);
            
            changes.push({
              selector: robustSelector,
              textContent: element.textContent,
              className: element.className,
              attributes: this.getElementAttributes(element),
              styles: element.style.cssText || '',
              // Add additional identifiers for YouTube
              ariaLabel: element.getAttribute('aria-label') || '',
              role: element.getAttribute('role') || '',
              dataTestId: element.getAttribute('data-testid') || '',
              // Mark as potentially modified
              isModified: this.isElementModified(element)
            });
          }
        });
      } catch (error) {
        // Ignore selector errors
      }
    });
    
    return changes;
  }

  getDevToolsModifiedElements() {
    // Find elements that have been modified via DevTools
    const modifiedElements = [];
    
    // Look for elements with inline styles (common DevTools modification)
    const elementsWithStyles = document.querySelectorAll('*[style]');
    elementsWithStyles.forEach(element => {
      if (element.style.cssText && element.style.cssText.trim()) {
        modifiedElements.push({
          selector: this.createRobustSelector(element),
          textContent: element.textContent,
          className: element.className,
          attributes: this.getElementAttributes(element),
          styles: element.style.cssText,
          ariaLabel: element.getAttribute('aria-label') || '',
          role: element.getAttribute('role') || '',
          dataTestId: element.getAttribute('data-testid') || '',
          isModified: true,
          modificationType: 'style'
        });
      }
    });
    
    // Look for elements with modified text content
    const allElements = document.querySelectorAll('*');
    allElements.forEach(element => {
      if (element.textContent && element.textContent.trim()) {
        // Check if this element's text looks like it was modified
        if (this.isTextModified(element)) {
          modifiedElements.push({
            selector: this.createRobustSelector(element),
            textContent: element.textContent,
            className: element.className,
            attributes: this.getElementAttributes(element),
            styles: element.style.cssText || '',
            ariaLabel: element.getAttribute('aria-label') || '',
            role: element.getAttribute('role') || '',
            dataTestId: element.getAttribute('data-testid') || '',
            isModified: true,
            modificationType: 'text'
          });
        }
      }
    });
    
    return modifiedElements;
  }

  isElementModified(element) {
    // Check if an element has been modified via DevTools
    return element.style.cssText && element.style.cssText.trim() !== '';
  }

  isTextModified(element) {
    // Check if text content looks like it was modified by user
    const text = element.textContent.trim();
    
    // Skip empty or very short text
    if (!text || text.length < 3) return false;
    
    // Check if it looks like a view count that was modified
    if (text.includes('view') || text.includes('views')) {
      // If it contains numbers and looks like a modified view count
      if (text.match(/\d/)) {
        return true;
      }
    }
    
    // Check if it has custom styling (likely modified)
    if (element.style.cssText && element.style.cssText.trim()) {
      return true;
    }
    
    return false;
  }

  createRobustSelector(element) {
    // Create a more robust selector that works better with YouTube's dynamic content
    
    // First try to use data attributes
    if (element.getAttribute('data-testid')) {
      return `[data-testid="${element.getAttribute('data-testid')}"]`;
    }
    
    // Try aria-label
    if (element.getAttribute('aria-label')) {
      return `[aria-label="${element.getAttribute('aria-label')}"]`;
    }
    
    // Try role
    if (element.getAttribute('role')) {
      return `[role="${element.getAttribute('role')}"]`;
    }
    
    // Use the existing method as fallback
    return this.generateSelector(element);
  }

  extractCSSChanges() {
    // Extract any inline styles or CSS modifications
    const styles = document.querySelectorAll('style');
    const cssChanges = [];
    
    styles.forEach(style => {
      if (style.textContent.trim()) {
        cssChanges.push({
          content: style.textContent,
          id: style.id || null
        });
      }
    });

    return cssChanges;
  }

  getModifiedElements() {
    // Get elements with inline styles or modified attributes
    const modifiedElements = [];
    const allElements = document.querySelectorAll('*');
    
    allElements.forEach(element => {
      if (element.style && element.style.cssText) {
        modifiedElements.push({
          selector: this.getElementSelector(element),
          styles: element.style.cssText,
          attributes: this.getElementAttributes(element)
        });
      }
    });

    return modifiedElements;
  }

  getElementSelector(element) {
    // Generate a unique selector for an element
    if (element.id) {
      return `#${element.id}`;
    }
    
    let path = [];
    let current = element;
    
    while (current && current !== document.body) {
      let selector = current.tagName.toLowerCase();
      
      if (current.className) {
        selector += '.' + current.className.split(' ').join('.');
      }
      
      path.unshift(selector);
      current = current.parentElement;
    }
    
    return path.join(' > ');
  }

  getElementAttributes(element) {
    const attributes = {};
    for (let attr of element.attributes) {
      if (attr.name !== 'style') { // Skip style as it's handled separately
        attributes[attr.name] = attr.value;
      }
    }
    return attributes;
  }

  async checkForRestore() {
    try {
      const storageKey = `changes_${this.currentUrl}`;
      const data = await chrome.storage.local.get([storageKey, 'lockEnabled']);
      
      if (data.lockEnabled !== false && data[storageKey]) {
        console.log('Inspect Lock: Found saved changes, waiting for page to load...');
        
        // Wait for YouTube's content to be fully loaded
        this.waitForYouTubeContent().then(async () => {
          console.log('Inspect Lock: YouTube content loaded, restoring changes...');
          await this.restoreChanges(data[storageKey]);
        });
      }
    } catch (error) {
      console.error('Inspect Lock: Error checking for restore:', error);
    }
  }

  waitForYouTubeContent() {
    return new Promise((resolve) => {
      // Check if YouTube's main content is loaded
      const checkContent = () => {
        // Look for YouTube's main video info elements
        const videoInfo = document.querySelector('ytd-video-view-count-renderer');
        const videoTitle = document.querySelector('h1.ytd-video-primary-info-renderer');
        const channelInfo = document.querySelector('ytd-channel-name');
        
        if (videoInfo || videoTitle || channelInfo) {
          console.log('Inspect Lock: YouTube content detected, proceeding with restoration');
          resolve();
        } else {
          // Wait a bit more and check again
          setTimeout(checkContent, 1000);
        }
      };
      
      // Start checking after a short delay
      setTimeout(checkContent, 1000);
    });
  }

  async restoreChanges(snapshot) {
    try {
      console.log('Inspect Lock: Starting restoration process...');
      
      // First, restore specific element changes (like YouTube view counts)
      if (snapshot.elementChanges && snapshot.elementChanges.length > 0) {
        console.log('Inspect Lock: Restoring element changes...');
        this.restoreElementChanges(snapshot.elementChanges);
      }
      
      // Restore CSS changes
      if (snapshot.cssChanges) {
        console.log('Inspect Lock: Restoring CSS changes...');
        this.restoreCSS(snapshot.cssChanges);
      }
      
      // Restore element-specific modifications
      if (snapshot.modifiedElements) {
        console.log('Inspect Lock: Restoring element modifications...');
        this.restoreElementModifications(snapshot.modifiedElements);
      }
      
      // Finally, restore HTML changes (but more carefully)
      if (snapshot.html) {
        console.log('Inspect Lock: Restoring HTML changes...');
        this.restoreHTML(snapshot.html);
      }
      
      console.log('Inspect Lock: All changes restored successfully');
    } catch (error) {
      console.error('Inspect Lock: Error restoring changes:', error);
    }
  }

  restoreElementChanges(elementChanges) {
    console.log('Inspect Lock: Attempting to restore', elementChanges.length, 'element changes');
    
    elementChanges.forEach((change, index) => {
      try {
        console.log(`Inspect Lock: Restoring change ${index + 1}/${elementChanges.length}:`, change.textContent);
        
        // Try multiple selector strategies to find the element
        let element = null;
        
        // First try the exact selector
        element = document.querySelector(change.selector);
        if (element) console.log('Found by exact selector');
        
        // If not found, try to find by text content pattern
        if (!element && change.textContent) {
          element = this.findElementByTextContent(change.textContent);
          if (element) console.log('Found by text content');
        }
        
        // If still not found, try to find by class pattern
        if (!element && change.className) {
          element = this.findElementByClassPattern(change.className);
          if (element) console.log('Found by class pattern');
        }
        
        // For YouTube, try to find by aria-label or role
        if (!element && (change.ariaLabel || change.role)) {
          element = this.findElementByAriaOrRole(change);
          if (element) console.log('Found by aria/role');
        }
        
        // Last resort: search for any element containing the text
        if (!element && change.textContent) {
          element = this.findElementByPartialText(change.textContent);
          if (element) console.log('Found by partial text');
        }
        
        // Super last resort: search for any element that might be the right one
        if (!element && change.textContent) {
          element = this.findElementByAnyMeans(change);
          if (element) console.log('Found by any means');
        }
        
        if (element) {
          // Restore the element
          this.restoreElementContent(element, change);
          console.log('Inspect Lock: Successfully restored element:', change.textContent);
        } else {
          console.warn('Inspect Lock: Could not find element to restore:', change.textContent);
        }
      } catch (error) {
        console.warn('Inspect Lock: Error restoring element change:', error);
      }
    });
  }

  findElementByAnyMeans(change) {
    // Super aggressive search for the element
    const allElements = Array.from(document.querySelectorAll('*'));
    
    // Look for elements with similar text content
    const candidates = allElements.filter(element => {
      if (!element.textContent) return false;
      
      const elementText = element.textContent.trim();
      const changeText = change.textContent.trim();
      
      // Check if texts are similar
      if (elementText === changeText) return true;
      if (elementText.includes(changeText)) return true;
      if (changeText.includes(elementText)) return true;
      
      // Check if they contain similar numbers (for view counts)
      const elementNumbers = elementText.match(/\d+/g);
      const changeNumbers = changeText.match(/\d+/g);
      
      if (elementNumbers && changeNumbers) {
        return elementNumbers.some(num => changeNumbers.includes(num));
      }
      
      return false;
    });
    
    if (candidates.length === 1) {
      return candidates[0];
    } else if (candidates.length > 1) {
      // Find the best candidate
      return this.findBestCandidate(candidates, change);
    }
    
    return null;
  }

  findBestCandidate(candidates, change) {
    let bestMatch = null;
    let bestScore = 0;
    
    candidates.forEach(element => {
      let score = 0;
      
      // Score based on text similarity
      if (element.textContent === change.textContent) score += 100;
      else if (element.textContent.includes(change.textContent)) score += 50;
      else if (change.textContent.includes(element.textContent)) score += 30;
      
      // Score based on context (YouTube-specific)
      if (element.closest('ytd-video-view-count-renderer')) score += 20;
      if (element.closest('[class*="view"]')) score += 15;
      if (element.closest('[class*="count"]')) score += 15;
      
      // Score based on visibility
      if (element.offsetWidth > 0 && element.offsetHeight > 0) score += 10;
      
      // Score based on position (prefer elements in main content area)
      const rect = element.getBoundingClientRect();
      if (rect.top > 100 && rect.top < window.innerHeight - 100) score += 5;
      
      if (score > bestScore) {
        bestScore = score;
        bestMatch = element;
      }
    });
    
    return bestMatch;
  }

  findElementByAriaOrRole(change) {
    // Try to find element by aria-label or role (common in YouTube)
    if (change.ariaLabel) {
      const element = document.querySelector(`[aria-label="${change.ariaLabel}"]`);
      if (element) return element;
    }
    
    if (change.role) {
      const element = document.querySelector(`[role="${change.role}"]`);
      if (element) return element;
    }
    
    if (change.dataTestId) {
      const element = document.querySelector(`[data-testid="${change.dataTestId}"]`);
      if (element) return element;
    }
    
    return null;
  }

  findElementByPartialText(textContent) {
    // Find element by partial text content (useful for YouTube view counts)
    // This is more flexible than exact text matching
    
    // First try to find elements that contain the text
    const elements = Array.from(document.querySelectorAll('*')).filter(element => {
      return element.textContent && element.textContent.includes(textContent);
    });
    
    if (elements.length === 1) {
      return elements[0];
    } else if (elements.length > 1) {
      // If multiple elements, find the one that's most likely the view count
      return this.findMostLikelyViewCount(elements, textContent);
    }
    
    return null;
  }

  findMostLikelyViewCount(elements, textContent) {
    // Find the element that's most likely a view count on YouTube
    let bestMatch = null;
    let bestScore = 0;
    
    elements.forEach(element => {
      let score = 0;
      
      // Check if it's in a video info section
      if (element.closest('ytd-video-view-count-renderer')) score += 10;
      if (element.closest('[class*="view"]')) score += 5;
      if (element.closest('[class*="count"]')) score += 5;
      
      // Check if the text looks like a view count
      if (textContent.includes('view') || textContent.includes('views')) score += 3;
      if (textContent.match(/\d/)) score += 2;
      
      // Check if it's visible
      if (element.offsetWidth > 0 && element.offsetHeight > 0) score += 1;
      
      if (score > bestScore) {
        bestScore = score;
        bestMatch = element;
      }
    });
    
    return bestMatch;
  }

  findElementByTextContent(textContent) {
    // Find element by its text content (useful for YouTube view counts)
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );
    
    let node;
    while (node = walker.nextNode()) {
      if (node.textContent && node.textContent.includes(textContent)) {
        return node.parentElement;
      }
    }
    
    return null;
  }

  findElementByClassPattern(className) {
    // Find element by class pattern (useful for YouTube's dynamic classes)
    const classes = className.split(' ').filter(c => c.length > 0);
    
    for (let i = 0; i < classes.length; i++) {
      const selector = `.${classes[i]}`;
      const elements = document.querySelectorAll(selector);
      
      if (elements.length === 1) {
        return elements[0];
      } else if (elements.length > 1) {
        // If multiple elements, try to find the most likely one
        return this.findMostLikelyElement(elements, className);
      }
    }
    
    return null;
  }

  findMostLikelyElement(elements, targetClassName) {
    // Find the element that most closely matches the target
    let bestMatch = null;
    let bestScore = 0;
    
    elements.forEach(element => {
      let score = 0;
      const elementClasses = element.className.split(' ').filter(c => c.length > 0);
      const targetClasses = targetClassName.split(' ').filter(c => c.length > 0);
      
      // Count matching classes
      targetClasses.forEach(targetClass => {
        if (elementClasses.includes(targetClass)) {
          score++;
        }
      });
      
      if (score > bestScore) {
        bestScore = score;
        bestMatch = element;
      }
    });
    
    return bestMatch;
  }

  restoreElementContent(element, change) {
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

  restoreHTML(html) {
    try {
      // Create a temporary container to parse the HTML
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = html;
      
      // Instead of replacing entire body, we'll restore specific elements
      // This preserves YouTube's JavaScript functionality
      console.log('Inspect Lock: Starting intelligent restoration...');
      
      // Restore specific elements by their selectors or IDs
      this.restoreSpecificElements(tempDiv);
      
      // Restore any added styles
      this.restoreAddedStyles(tempDiv);
      
      console.log('Inspect Lock: Intelligent restoration completed');
    } catch (error) {
      console.error('Inspect Lock: Error during HTML restoration:', error);
    }
  }

  restoreSpecificElements(tempDiv) {
    // Get all elements with data attributes or specific classes that we might have modified
    const modifiedElements = tempDiv.querySelectorAll('[data-inspect-lock], .inspect-lock-modified');
    
    modifiedElements.forEach(element => {
      try {
        // Try to find the corresponding element in the current page
        const selector = this.generateSelector(element);
        const currentElement = document.querySelector(selector);
        
        if (currentElement) {
          // Restore the element's content and attributes
          this.restoreElement(currentElement, element);
        }
      } catch (error) {
        console.warn('Inspect Lock: Could not restore element:', error);
      }
    });
  }

  generateSelector(element) {
    // Generate a unique selector for the element
    if (element.id) {
      return `#${element.id}`;
    }
    
    // For YouTube, try to use more specific selectors
    if (element.className) {
      const classes = element.className.split(' ').filter(c => c.length > 0);
      if (classes.length > 0) {
        // Use the most specific class
        return `.${classes[0]}`;
      }
    }
    
    // Fallback to tag name
    return element.tagName.toLowerCase();
  }

  restoreElement(currentElement, savedElement) {
    // Restore text content if it was modified
    if (savedElement.textContent !== currentElement.textContent) {
      currentElement.textContent = savedElement.textContent;
    }
    
    // Restore attributes
    Array.from(savedElement.attributes).forEach(attr => {
      if (attr.name !== 'data-inspect-lock') {
        currentElement.setAttribute(attr.name, attr.value);
      }
    });
    
    // Restore styles
    if (savedElement.style.cssText) {
      currentElement.style.cssText = savedElement.style.cssText;
    }
    
    // Mark as restored
    currentElement.setAttribute('data-inspect-lock-restored', 'true');
  }

  restoreAddedStyles(tempDiv) {
    // Restore any styles we added
    const existingHead = document.head;
    
    // Remove any existing Inspect Lock styles
    const existingStyles = existingHead.querySelectorAll('style[data-inspect-lock]');
    existingStyles.forEach(style => style.remove());
    
    // Add new styles from the saved HTML
    const newStyles = tempDiv.querySelectorAll('style');
    newStyles.forEach(style => {
      const newStyle = document.createElement('style');
      newStyle.textContent = style.textContent;
      newStyle.setAttribute('data-inspect-lock', 'true');
      existingHead.appendChild(newStyle);
    });
  }

  restoreCSS(cssChanges) {
    cssChanges.forEach(cssChange => {
      if (cssChange.content) {
        const style = document.createElement('style');
        style.textContent = cssChange.content;
        style.setAttribute('data-inspect-lock', 'true');
        
        if (cssChange.id) {
          style.id = cssChange.id;
        }
        
        document.head.appendChild(style);
      }
    });
  }

  restoreElementModifications(modifiedElements) {
    modifiedElements.forEach(mod => {
      try {
        const element = document.querySelector(mod.selector);
        if (element) {
          // Restore styles
          if (mod.styles) {
            element.style.cssText = mod.styles;
          }
          
          // Restore attributes
          if (mod.attributes) {
            Object.entries(mod.attributes).forEach(([name, value]) => {
              element.setAttribute(name, value);
            });
          }
        }
      } catch (error) {
        console.warn('Inspect Lock: Could not restore element:', mod.selector);
      }
    });
  }

  // Method to clear saved changes for current page
  async clearCurrentPageChanges() {
    try {
      const storageKey = `changes_${this.currentUrl}`;
      await chrome.storage.local.remove(storageKey);
      console.log('Inspect Lock: Current page changes cleared');
    } catch (error) {
      console.error('Inspect Lock: Error clearing changes:', error);
    }
  }

  // Method to update lock status
  async updateLockStatus(enabled) {
    this.isLocked = enabled;
    await chrome.storage.local.set({ lockEnabled: enabled });
  }
}

// Initialize Inspect Lock when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    window.inspectLock = new InspectLock();
  });
} else {
  window.inspectLock = new InspectLock();
}

// Make Inspect Lock available globally for DevTools access
window.InspectLock = {
  save: () => {
    if (window.inspectLock) {
      window.inspectLock.manualSave();
    } else {
      console.log('Inspect Lock: Extension not ready yet');
    }
  },
  status: () => {
    if (window.inspectLock) {
      console.log('Inspect Lock Status:', {
        isLocked: window.inspectLock.isLocked,
        currentUrl: window.inspectLock.currentUrl
      });
    } else {
      console.log('Inspect Lock: Extension not ready yet');
    }
  },
  forceRestore: async () => {
    if (window.inspectLock) {
      console.log('Inspect Lock: Force restoring changes...');
      const storageKey = `changes_${window.inspectLock.currentUrl}`;
      const data = await chrome.storage.local.get([storageKey]);
      if (data[storageKey]) {
        await window.inspectLock.restoreChanges(data[storageKey]);
      } else {
        console.log('Inspect Lock: No saved changes found');
      }
    } else {
      console.log('Inspect Lock: Extension not ready yet');
    }
  }
};

console.log('Inspect Lock: Extension loaded! Use InspectLock.save() to manually save changes');
console.log('Inspect Lock: Use InspectLock.status() to check status');
console.log('Inspect Lock: Use InspectLock.forceRestore() to force restore changes');

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'clearChanges') {
    window.inspectLock.clearCurrentPageChanges();
    sendResponse({ success: true });
  } else if (request.action === 'updateLockStatus') {
    window.inspectLock.updateLockStatus(request.enabled);
    sendResponse({ success: true });
  }
  return true;
});
const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const sleep = ms => new Promise(res => setTimeout(res, ms));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const unique = arr => [...new Set(arr)];

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const unique = arr => [...new Set(arr)];

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const unique = arr => [...new Set(arr)];

const unique = arr => [...new Set(arr)];

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const debounce = (fn, delay) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), delay); }; };

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const formatCurrency = (n, cur='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency:cur}).format(n);

const unique = arr => [...new Set(arr)];

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const pick = (obj, keys) => Object.fromEntries(keys.filter(k=>k in obj).map(k=>[k,obj[k]]));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const unique = arr => [...new Set(arr)];

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const sleep = ms => new Promise(res => setTimeout(res, ms));

const groupBy = (arr, key) => arr.reduce((acc,i) => { (acc[i[key]]=acc[i[key]]||[]).push(i); return acc; }, {});

async function fetchJSON(url, options={}) { const r=await fetch(url,options); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

const deepClone = obj => JSON.parse(JSON.stringify(obj));

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const range = (s, e, step=1) => { const r=[]; for(let i=s;i<e;i+=step) r.push(i); return r; };

const throttle = (fn, limit) => { let inT; return (...a) => { if (!inT) { fn(...a); inT=true; setTimeout(()=>(inT=false),limit); } }; };

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

const deepClone = obj => JSON.parse(JSON.stringify(obj));


const storage = {
  get: (key, fallback = null) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  remove: (key) => localStorage.removeItem(key),
};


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


const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));


const clamp = (val, min, max) => Math.min(Math.max(val, min), max);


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


const debounce = (fn, delay) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
};


const omit = (obj, keys) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));


const toCamelCase = (str) =>
  str.replace(/[-_](.)/g, (_, c) => c.toUpperCase());


const compose = (...fns) => (value) => fns.reduceRight((v, fn) => fn(v), value);


async function fetchJSON(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  return res.json();
}


const sleep = (ms) => new Promise((res) => setTimeout(res, ms));


const omit = (obj, keys) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));


const compose = (...fns) => (value) => fns.reduceRight((v, fn) => fn(v), value);


const pipe = (...fns) => (value) => fns.reduce((v, fn) => fn(v), value);


const copyToClipboard = async (text) => {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  } else {
    const el = document.createElement('textarea');
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
};

// [2026-04-02 09:00:00]
// update


const storage = {
  get: (key, fallback = null) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  remove: (key) => localStorage.removeItem(key),
};


const generateId = (length = 8) =>
  Math.random().toString(36).substring(2, 2 + length);


const copyToClipboard = async (text) => {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  } else {
    const el = document.createElement('textarea');
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
};

// [2026-06-18 09:00:00]
// update


const copyToClipboard = async (text) => {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  } else {
    const el = document.createElement('textarea');
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
};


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

// [2026-04-08 10:17:00]
// update

// [2026-05-09 11:34:00]
// update

// [2026-07-19 09:00:00]
// update

// [2026-07-19 10:17:00]
// update

// [2026-01-22 09:00:00]
// update

// [2026-03-25 09:00:00]
// update

// [2026-06-12 10:17:00]
// update

// [2026-03-13 10:17:00]
// update
