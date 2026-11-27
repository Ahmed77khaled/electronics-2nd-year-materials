(function() {
  const searchInput = document.getElementById('directory-search');
  if (!searchInput) return;
  const clearBtn = document.getElementById('search-clear');
  const resetBtn = document.getElementById('btn-reset-search');
  const countText = document.getElementById('search-count-text');
  const emptyState = document.getElementById('empty-state');
  const branchesContainer = document.getElementById('directory-branches');
  const branches = Array.from(document.querySelectorAll('.branch'));
  const filterTags = Array.from(document.querySelectorAll('.filter-tag'));

  // Arabic normalization
  function normalizeText(str) {
    if (!str) return '';
    return str
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, '') // Tashkeel
      .replace(/[أإآٱ]/g, 'ا')                  // Alef
      .replace(/ة/g, 'ه')                       // Taa Marbuta
      .replace(/[يى]/g, 'ي')                    // Yaa
      .replace(/\u0640/g, '')                   // Tatweel
      .replace(/\s+/g, ' ')                     // Whitespace
      .trim();
  }

  // Filter logic
  function performFilter(rawQuery, activeCategory) {
    const q = normalizeText(rawQuery);
    const tokens = q.split(' ').filter(Boolean);
    let visibleBranchCount = 0;

    clearBtn.classList.toggle('active', rawQuery.length > 0);

    branches.forEach(branch => {
      const subjectText = normalizeText(branch.getAttribute('data-subject') || '') + ' ' + normalizeText(branch.textContent || '');
      const cards = Array.from(branch.querySelectorAll('.card'));
      let branchHasMatch = false;

      // Check category tag filter first
      let categoryMatch = true;
      if (activeCategory && activeCategory !== 'all') {
        if (activeCategory === 'sheets') {
          categoryMatch = /شيت|sheet/i.test(subjectText);
        } else if (activeCategory === 'exams') {
          categoryMatch = /امتحان|فاينل|ميدترم|كويز|exam|final|midterm|quiz/i.test(subjectText);
        } else if (activeCategory === 'lectures') {
          categoryMatch = /محاضر|مذكر|سكشن|كشكول|lecture|material|revision/i.test(subjectText);
        } else if (activeCategory === 'youtube') {
          categoryMatch = /يوتيوب|فيديو|youtube|playlist/i.test(subjectText);
        }
      }

      if (!categoryMatch) {
        branch.classList.add('hidden');
        return;
      }

      // If no query string, show branch
      if (tokens.length === 0) {
        branch.classList.remove('hidden');
        cards.forEach(card => card.style.display = '');
        visibleBranchCount++;
        return;
      }

      // Match query tokens
      cards.forEach(card => {
        const cardText = normalizeText(card.getAttribute('data-card') || '') + ' ' + normalizeText(card.textContent || '');
        const cardMatches = tokens.every(token => cardText.includes(token));

        if (cardMatches) {
          card.style.display = '';
          branchHasMatch = true;
        } else {
          // If the subject header itself matches all tokens, keep all cards visible
          const subjectHeaderMatches = tokens.every(token => subjectText.includes(token));
          if (subjectHeaderMatches) {
            card.style.display = '';
            branchHasMatch = true;
          } else {
            card.style.display = 'none';
          }
        }
      });

      if (branchHasMatch) {
        branch.classList.remove('hidden');
        visibleBranchCount++;
      } else {
        branch.classList.add('hidden');
      }
    });

    // Update status text and empty state
    if (visibleBranchCount === 0) {
      emptyState.style.display = 'block';
      branchesContainer.style.display = 'none';
      countText.textContent = 'لا توجد نتائج مطابقة';
    } else {
      emptyState.style.display = 'none';
      branchesContainer.style.display = 'grid';
      if (tokens.length > 0 || (activeCategory && activeCategory !== 'all')) {
        countText.textContent = `تم العثور على ${visibleBranchCount} مواد مطابقة`;
      } else {
        countText.textContent = `معروض ${branches.length} مواد دراسية`;
      }
    }
  }

  // Get active category
  function getActiveCategory() {
    const active = document.querySelector('.filter-tag.active');
    return active ? active.getAttribute('data-filter') : 'all';
  }

  // Event Listeners
  document.addEventListener('portal:materials-updated', function() {
    performFilter(searchInput.value, getActiveCategory());
  });

  searchInput.addEventListener('input', function() {
    performFilter(this.value, getActiveCategory());
  });

  clearBtn.addEventListener('click', function() {
    searchInput.value = '';
    searchInput.focus();
    performFilter('', getActiveCategory());
  });

  resetBtn.addEventListener('click', function() {
    searchInput.value = '';
    filterTags.forEach(t => t.classList.remove('active'));
    document.querySelector('[data-filter="all"]').classList.add('active');
    performFilter('', 'all');
    searchInput.focus();
  });

  // Filter tags click
  filterTags.forEach(tag => {
    tag.addEventListener('click', function() {
      filterTags.forEach(t => t.classList.remove('active'));
      this.classList.add('active');
      performFilter(searchInput.value, this.getAttribute('data-filter'));
    });
  });

  // Keyboard Shortcuts (Ctrl+K or '/' to focus search, Esc to clear)
  document.addEventListener('keydown', function(e) {
    if (document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (e.key === '/' && document.activeElement !== searchInput)) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    } else if (e.key === 'Escape' && document.activeElement === searchInput) {
      if (searchInput.value) {
        searchInput.value = '';
        performFilter('', getActiveCategory());
      } else {
        searchInput.blur();
      }
    }
  });

})();
