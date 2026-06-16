// ==========================================================================
// APPLICATION STATE
// ==========================================================================
let allNotes = [];
let selectedNotes = new Set(); // Stores note.id
let currentFilter = 'all';
let searchQuery = '';

// Color palette mapping based on update type
const TYPE_STYLES = {
    'Feature': {
        color: '#10b981',
        bg: 'rgba(16, 185, 129, 0.08)',
        border: 'rgba(16, 185, 129, 0.25)'
    },
    'Breaking': {
        color: '#ef4444',
        bg: 'rgba(239, 68, 68, 0.08)',
        border: 'rgba(239, 68, 68, 0.25)'
    },
    'Issue': {
        color: '#f59e0b',
        bg: 'rgba(245, 158, 11, 0.08)',
        border: 'rgba(245, 158, 11, 0.25)'
    },
    'Announcement': {
        color: '#3b82f6',
        bg: 'rgba(59, 130, 246, 0.08)',
        border: 'rgba(59, 130, 246, 0.25)'
    },
    'Change': {
        color: '#a855f7',
        bg: 'rgba(168, 85, 247, 0.08)',
        border: 'rgba(168, 85, 247, 0.25)'
    },
    'Update': {
        color: '#06b6d4',
        bg: 'rgba(6, 182, 212, 0.08)',
        border: 'rgba(6, 182, 212, 0.25)'
    }
};

const DEFAULT_STYLE = {
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.08)',
    border: 'rgba(148, 163, 184, 0.25)'
};

// ==========================================================================
// DOM ELEMENTS
// ==========================================================================
const refreshBtn = document.getElementById('refresh-btn');
const refreshSpinner = document.getElementById('refresh-spinner');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const filterContainer = document.getElementById('filter-container');
const resultsCount = document.getElementById('results-count');
const lastUpdatedTime = document.getElementById('last-updated-time');
const errorBanner = document.getElementById('error-banner');
const errorMessage = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-btn');
const loadingSkeleton = document.getElementById('loading-skeleton');
const emptyState = document.getElementById('empty-state');
const updatesList = document.getElementById('updates-list');
const resetFiltersBtn = document.getElementById('reset-filters-btn');

// Tweet Composer elements
const tweetPanel = document.getElementById('tweet-panel');
const selectedBadgeCount = document.getElementById('selected-badge-count');
const charCounter = document.getElementById('char-counter');
const tweetTextarea = document.getElementById('tweet-textarea');
const postTweetBtn = document.getElementById('post-tweet-btn');
const closePanelBtn = document.getElementById('close-panel-btn');
const selectionSummaryHeader = document.getElementById('selection-summary-header');
const selectionCountText = document.getElementById('selection-count-text');
const clearSelectionsBtn = document.getElementById('clear-selections-btn');
const toastContainer = document.getElementById('toast-container');

// ==========================================================================
// TOAST NOTIFICATIONS
// ==========================================================================
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-circle-info';
    if (type === 'success') iconClass = 'fa-circle-check';
    if (type === 'error') iconClass = 'fa-circle-xmark';
    
    toast.innerHTML = `
        <i class="fa-solid ${iconClass}"></i>
        <span>${message}</span>
    `;
    
    toastContainer.appendChild(toast);
    
    // Fade out after 3.5s
    setTimeout(() => {
        toast.classList.add('toast-fade-out');
        toast.addEventListener('animationend', () => {
            toast.remove();
        });
    }, 3500);
}

// ==========================================================================
// API FETCH
// ==========================================================================
async function fetchReleaseNotes() {
    // UI Loading state
    refreshSpinner.classList.add('active');
    refreshBtn.disabled = true;
    errorBanner.style.display = 'none';
    updatesList.style.display = 'none';
    emptyState.style.display = 'none';
    loadingSkeleton.style.display = 'grid';
    
    try {
        const response = await fetch('/api/release-notes');
        const data = await response.json();
        
        if (data.success) {
            // Process and tag notes with unique IDs
            allNotes = data.notes.map((note, index) => ({
                ...note,
                id: `note-${index}`
            }));
            
            // Clear selections when feed updates
            clearSelections();
            
            // Update timestamp UI
            const now = new Date();
            lastUpdatedTime.textContent = `Last checked: ${now.toLocaleTimeString()}`;
            
            // Filter and Render
            filterAndRender();
            
            showToast(`Loaded ${allNotes.length} release notes successfully!`, 'success');
        } else {
            throw new Error(data.error || 'Unknown error');
        }
    } catch (err) {
        console.error('Error fetching release notes:', err);
        errorMessage.textContent = err.message || 'Check your server connection.';
        errorBanner.style.display = 'flex';
        showToast('Failed to fetch release notes.', 'error');
    } finally {
        refreshSpinner.classList.remove('active');
        refreshBtn.disabled = false;
        loadingSkeleton.style.display = 'none';
    }
}

// ==========================================================================
// RENDER & FILTER LOGIC
// ==========================================================================
function filterAndRender() {
    let filtered = allNotes;
    
    // 1. Filter by Type
    if (currentFilter !== 'all') {
        filtered = filtered.filter(note => note.type.toLowerCase() === currentFilter.toLowerCase());
    }
    
    // 2. Filter by Search Query
    if (searchQuery) {
        const query = searchQuery.toLowerCase();
        filtered = filtered.filter(note => {
            return (
                note.date.toLowerCase().includes(query) ||
                note.type.toLowerCase().includes(query) ||
                note.plain_text.toLowerCase().includes(query)
            );
        });
    }
    
    // Update count display
    resultsCount.textContent = `Showing ${filtered.length} of ${allNotes.length} updates`;
    
    // Handle view states
    if (filtered.length === 0) {
        updatesList.style.display = 'none';
        emptyState.style.display = 'flex';
    } else {
        emptyState.style.display = 'none';
        updatesList.style.display = 'grid';
        renderNotesList(filtered);
    }
}

function renderNotesList(notes) {
    updatesList.innerHTML = '';
    
    notes.forEach(note => {
        const isSelected = selectedNotes.has(note.id);
        const typeStyle = TYPE_STYLES[note.type] || DEFAULT_STYLE;
        
        const card = document.createElement('article');
        card.className = `update-card glass-panel ${isSelected ? 'selected' : ''}`;
        card.id = note.id;
        
        // Apply type-specific colors via CSS variables
        card.style.setProperty('--type-color', typeStyle.color);
        card.style.setProperty('--type-bg-color', typeStyle.bg);
        card.style.setProperty('--type-border-color', typeStyle.border);
        
        card.innerHTML = `
            <div class="card-header">
                <div class="card-meta-left">
                    <label class="card-select-container" onclick="event.stopPropagation()">
                        <input type="checkbox" class="card-checkbox" data-id="${note.id}" ${isSelected ? 'checked' : ''}>
                        <span class="custom-checkbox"></span>
                    </label>
                    <span class="card-badge">${note.type}</span>
                    <span class="card-date">${note.date}</span>
                </div>
                <div class="card-tweet-action" onclick="event.stopPropagation()">
                    <button class="btn-card-tweet" title="Tweet this update">
                        <i class="fa-brands fa-x-twitter"></i>
                        <span>Tweet</span>
                    </button>
                </div>
            </div>
            <div class="card-body">
                ${note.description}
            </div>
            <div class="card-footer">
                <a href="${note.link}" target="_blank" rel="noopener noreferrer" class="btn-text-only" onclick="event.stopPropagation()">
                    <i class="fa-solid fa-arrow-up-right-from-square"></i> Original release notes
                </a>
            </div>
        `;
        
        // Add card click listener to select/deselect (for premium interactive feel)
        card.addEventListener('click', (e) => {
            // Prevent selection if user is clicking on links or other actions
            if (e.target.closest('a') || e.target.closest('button')) return;
            
            toggleNoteSelection(note.id);
        });
        
        // Checkbox listener
        const checkbox = card.querySelector('.card-checkbox');
        checkbox.addEventListener('change', (e) => {
            toggleNoteSelection(note.id);
        });
        
        // Direct card tweet button (single select & open panel)
        const tweetBtn = card.querySelector('.btn-card-tweet');
        tweetBtn.addEventListener('click', () => {
            clearSelections();
            toggleNoteSelection(note.id);
            tweetTextarea.focus();
        });
        
        updatesList.appendChild(card);
    });
}

// ==========================================================================
// SELECTION MANAGEMENT & COMPOSER INTEGRATION
// ==========================================================================
function toggleNoteSelection(id) {
    if (selectedNotes.has(id)) {
        selectedNotes.delete(id);
    } else {
        selectedNotes.add(id);
    }
    
    // Re-sync UI for cards
    const card = document.getElementById(id);
    if (card) {
        const checkbox = card.querySelector('.card-checkbox');
        if (selectedNotes.has(id)) {
            card.classList.add('selected');
            if (checkbox) checkbox.checked = true;
        } else {
            card.classList.remove('selected');
            if (checkbox) checkbox.checked = false;
        }
    }
    
    updateTweetPanelState();
}

function clearSelections() {
    selectedNotes.clear();
    // Re-sync all card UIs
    document.querySelectorAll('.update-card').forEach(card => {
        card.classList.remove('selected');
        const checkbox = card.querySelector('.card-checkbox');
        if (checkbox) checkbox.checked = false;
    });
    
    updateTweetPanelState();
}

function updateTweetPanelState() {
    const count = selectedNotes.size;
    
    if (count === 0) {
        tweetPanel.style.display = 'none';
        selectionSummaryHeader.style.display = 'none';
        return;
    }
    
    // Show panels
    tweetPanel.style.display = 'flex';
    selectionSummaryHeader.style.display = 'flex';
    
    // Update counts
    selectionCountText.textContent = `${count} update${count > 1 ? 's' : ''} selected`;
    selectedBadgeCount.textContent = `${count} update${count > 1 ? 's' : ''} selected`;
    
    // Generate text template
    generateAndSetTweetText();
}

function generateAndSetTweetText() {
    const selectedIds = Array.from(selectedNotes);
    const selectedData = allNotes.filter(note => selectedIds.includes(note.id));
    
    let tweetText = '';
    const shareLink = "https://docs.cloud.google.com/bigquery/docs/release-notes";
    
    if (selectedData.length === 1) {
        // Single update format
        const note = selectedData[0];
        // Shorten content nicely if it's too long
        let cleanDesc = note.plain_text;
        
        // Build the base tweet
        const header = `📢 BigQuery Update (${note.date})\n[${note.type}] `;
        const footer = `\n\nMore info: ${shareLink}`;
        
        const availableChars = 280 - header.length - footer.length;
        
        if (cleanDesc.length > availableChars) {
            cleanDesc = cleanDesc.substring(0, availableChars - 3) + '...';
        }
        
        tweetText = `${header}${cleanDesc}${footer}`;
    } else {
        // Multiple updates format
        const header = `📢 BigQuery Release Notes Roundup:\n\n`;
        const footer = `\nMore info: ${shareLink}`;
        
        let itemsText = '';
        selectedData.forEach(note => {
            let noteDesc = note.plain_text;
            if (noteDesc.length > 50) {
                noteDesc = noteDesc.substring(0, 47) + '...';
            }
            itemsText += `• [${note.type}] ${noteDesc}\n`;
        });
        
        const availableChars = 280 - header.length - footer.length;
        if (itemsText.length > availableChars) {
            itemsText = itemsText.substring(0, availableChars - 3) + '...';
        }
        
        tweetText = `${header}${itemsText}${footer}`;
    }
    
    tweetTextarea.value = tweetText;
    updateCharCounter();
}

function updateCharCounter() {
    const textLength = tweetTextarea.value.length;
    charCounter.textContent = `${textLength} / 280`;
    
    // Style counter based on character budget
    charCounter.className = 'character-limit-indicator';
    if (textLength > 280) {
        charCounter.classList.add('limit-exceeded');
        postTweetBtn.disabled = true;
    } else if (textLength > 250) {
        charCounter.classList.add('limit-near');
        postTweetBtn.disabled = false;
    } else {
        postTweetBtn.disabled = false;
    }
}

// ==========================================================================
// EVENTS & INITIALIZATION
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
    // 1. Initial Feed Fetch
    fetchReleaseNotes();
    
    // 2. Refresh Actions
    refreshBtn.addEventListener('click', fetchReleaseNotes);
    retryBtn.addEventListener('click', fetchReleaseNotes);
    
    // 3. Search Actions
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        if (searchQuery) {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        filterAndRender();
    });
    
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        filterAndRender();
        searchInput.focus();
    });
    
    // 4. Filter Chip Actions
    filterContainer.addEventListener('click', (e) => {
        const chip = e.target.closest('.filter-chip');
        if (!chip) return;
        
        // Toggle active styling
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        
        currentFilter = chip.getAttribute('data-type');
        filterAndRender();
    });
    
    // 5. Reset Filter Button in Empty State
    resetFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        document.getElementById('filter-all').classList.add('active');
        currentFilter = 'all';
        
        filterAndRender();
    });
    
    // 6. Selection Summary Handlers
    clearSelectionsBtn.addEventListener('click', clearSelections);
    closePanelBtn.addEventListener('click', clearSelections);
    
    // 7. Textarea Keyup Listener for Character Count
    tweetTextarea.addEventListener('input', updateCharCounter);
    
    // 8. Tweet Submission Intent
    postTweetBtn.addEventListener('click', () => {
        const tweetContent = tweetTextarea.value;
        if (tweetContent.length > 280) {
            showToast("Tweet content exceeds the 280 character limit!", "error");
            return;
        }
        
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetContent)}`;
        window.open(twitterIntentUrl, '_blank', 'width=550,height=420');
        showToast("Opened X / Twitter sharing dialog!", "success");
    });
});
