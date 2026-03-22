document.addEventListener('DOMContentLoaded', () => {
    // --- SUPABASE CLIENT SETUP ---
    const SUPABASE_URL = 'https://ghnrzbsaydexwaqestss.supabase.co';
    const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdobnJ6YnNheWRleHdhcWVzdHNzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQxMTc1NjQsImV4cCI6MjA4OTY5MzU2NH0.Bj6k1K8-MBARXFtT7XGRktg1uVxsl6acUtjpC0xfSJg';
    const SUPABASE_BUCKET_NAME = 'members.avatars';
    const GROUP_HISTORY_BUCKET = 'foto_grupo_historial';

    const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

    // --- DOM ELEMENTS ---
    const userSelect = document.getElementById('user-select');
    const userAvatar = document.getElementById('user-avatar-button');
    const leaderboardList = document.getElementById('leaderboard-list');
    const calendarView = document.getElementById('calendar-view');
    const addEventForm = document.getElementById('add-event-form');
    const pabloQuotesFeed = document.getElementById('pablo-quotes-feed');
    const userQuoteStatus = document.getElementById('user-quote-status');

    // --- STATE ---
    let members = [];
    let groupHistoryImages = [];

    // --- TAB SWITCHING LOGIC ---
    const navLinks = document.querySelectorAll('.nav-item');
    const views = document.querySelectorAll('.view');

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('href').substring(1);

            // Security Gate: Protect tabs if no member is selected
            if (targetId !== 'view-home' && (!userSelect.value || userSelect.value === '')) {
                showToast('¡Selecciona tu usuario de la lista desplegable de arriba primero!');
                link.classList.add('shake');
                setTimeout(() => link.classList.remove('shake'), 400);
                return;
            }

            // Remove active class from all links and views
            navLinks.forEach(nav => nav.classList.remove('active-nav'));
            views.forEach(view => view.classList.remove('active'));

            // Add active class to clicked link and target view
            link.classList.add('active-nav');
            const targetView = document.getElementById(targetId);
            if (targetView) {
                targetView.classList.add('active');
            }
        });
    });

    // --- HELPER FUNCTIONS ---
    function getAvatarUrl(filename) {
        if (!filename) {
            return 'https://via.placeholder.com/100'; // Default placeholder
        }
        return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKET_NAME}/${filename}`;
    }

    function parseHistoryDate(filename) {
        const match = filename.match(/^(\d{2})(\d{2})(\d{2})/);
        if (!match) return 'Testigo del Pasado'; 
        
        let [_, yy, mm, dd] = match;
        const year = parseInt(yy, 10) + 2000;
        const month = parseInt(mm, 10) - 1; 
        
        const dateObj = new Date(year, month, dd);
        return dateObj.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
    }

    async function loadDefaultGroupAvatar() {
        const { data, error } = await supabaseClient
            .storage
            .from(GROUP_HISTORY_BUCKET)
            .list('', {
                limit: 50, offset: 0, sortBy: { column: 'name', order: 'desc' }
            });

        let targetFileName = '260308.jpg';

        if (!error && data) {
            const validFiles = data.filter(f => f.name && f.name !== '.emptyFolderPlaceholder');
            if (validFiles.length > 0) {
                targetFileName = validFiles[0].name;
                
                groupHistoryImages = validFiles.map(file => {
                    const { data: pUrl } = supabaseClient.storage.from(GROUP_HISTORY_BUCKET).getPublicUrl(file.name);
                    return {
                        url: pUrl.publicUrl,
                        dateStr: parseHistoryDate(file.name)
                    };
                });
            }
        }

        if (groupHistoryImages.length === 0) {
            const { data: fallbackUrlData } = supabaseClient.storage.from(GROUP_HISTORY_BUCKET).getPublicUrl(targetFileName);
            groupHistoryImages.push({
                url: fallbackUrlData.publicUrl,
                dateStr: parseHistoryDate(targetFileName)
            });
        }

        userAvatar.src = groupHistoryImages[0].url;

        userAvatar.onerror = () => {
            userAvatar.src = 'https://via.placeholder.com/64';
            showToast('El bucket foto_grupo_historial debe configurarse como PÚBLICO');
            userAvatar.onerror = null;
        };
    }

    function displayError(message) {
        console.error(message);
        showToast(message);
    }

    function showToast(message) {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = message;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    // --- DATA FETCHING & RENDERING ---

    /**
     * Fetches members from Supabase and populates the user dropdown HTML.
     */
    async function fetchMembers() {
        const { data, error } = await supabaseClient
            .from('members')
            .select('id, name, avatar_url, quote_status');

        if (error) {
            console.error('Error fetching members:', error);
            displayError('Error: No se pudieron cargar los miembros.');
            return;
        }

        if (!data || data.length === 0) {
            displayError('No se encontraron miembros en la base de datos.');
            return;
        }

        members = data;
        userSelect.innerHTML = ''; // Clear loading message

        // Add a default, disabled option
        const defaultOption = document.createElement('option');
        defaultOption.textContent = 'Selecciona un miembro...';
        defaultOption.value = '';
        defaultOption.disabled = true;
        defaultOption.selected = true;
        userSelect.appendChild(defaultOption);

        // Populate with members
        members.forEach(member => {
            const option = document.createElement('option');
            option.textContent = member.name;
            option.value = member.id;
            userSelect.appendChild(option);
        });
    }

    /**
     * Resets local storage and ensures no user is auto-selected on load.
     */
    function checkCurrentUser() {
        localStorage.removeItem('currentUserId');
        localStorage.removeItem('currentUser');
        userSelect.value = '';
        loadDefaultGroupAvatar(); // Llama a la nueva fusión de lógica
    }

    /**
     * Loads all initial data from Supabase and sets up components.
     */
    async function initializeApp() {
        await fetchMembers();
        checkCurrentUser();

        // --- EVENT LISTENERS ---
        const quoteContainer = document.querySelector('.quote-container');
        const saveQuoteBtn = document.getElementById('save-quote-btn');
        const quoteBtnIcon = document.getElementById('quote-btn-icon');
        let isEditingQuote = false;
        let originalQuote = '';

        // Hide quote interface until user is selected
        if (quoteContainer) quoteContainer.style.display = 'none';

        userSelect.addEventListener('change', () => {
            const selectedUserId = userSelect.value;
            const selectedMember = members.find(m => m.id == selectedUserId);

            if (selectedMember) {
                localStorage.setItem('currentUser', selectedMember.name);
                localStorage.setItem('currentUserId', selectedMember.id);
                userAvatar.src = getAvatarUrl(selectedMember.avatar_url);
                userQuoteStatus.textContent = selectedMember.quote_status || '';
                originalQuote = selectedMember.quote_status || '';

                if (quoteContainer) quoteContainer.style.display = 'flex';

                // Reset edit state
                isEditingQuote = false;
                userQuoteStatus.contentEditable = 'false';
                userQuoteStatus.classList.remove('editing');
                quoteBtnIcon.textContent = 'edit';
                saveQuoteBtn.title = 'Editar frase';
            }
        });

        saveQuoteBtn.addEventListener('click', async () => {
            if (!isEditingQuote) {
                // Switch to Edit Mode
                isEditingQuote = true;
                userQuoteStatus.contentEditable = 'true';
                userQuoteStatus.classList.add('editing');
                userQuoteStatus.focus();

                // Move cursor to the end
                const selection = window.getSelection();
                const range = document.createRange();
                range.selectNodeContents(userQuoteStatus);
                range.collapse(false);
                selection.removeAllRanges();
                selection.addRange(range);

                quoteBtnIcon.textContent = 'save';
                saveQuoteBtn.title = 'Guardar cambios';
            } else {
                // Switch to Save Mode
                const currentUserId = localStorage.getItem('currentUserId');
                if (!currentUserId) return;

                const newQuote = userQuoteStatus.textContent.trim();
                const memberToUpdate = members.find(m => m.id == currentUserId);

                if (memberToUpdate && newQuote !== originalQuote) {
                    memberToUpdate.quote_status = newQuote;
                    originalQuote = newQuote;

                    const { error } = await supabaseClient
                        .from('members')
                        .update({ quote_status: newQuote })
                        .eq('id', currentUserId);

                    if (error) {
                        console.error('Error updating quote:', error);
                        alert('Error al guardar tu estado en la nube.');
                    }
                }

                // Always exit edit mode
                isEditingQuote = false;
                userQuoteStatus.contentEditable = 'false';
                userQuoteStatus.classList.remove('editing');
                quoteBtnIcon.textContent = 'edit';
                saveQuoteBtn.title = 'Editar frase';
            }
        });

        userQuoteStatus.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && isEditingQuote) {
                e.preventDefault();
                saveQuoteBtn.click();
            }
        });

        const imageModal = document.getElementById('image-modal');
        const modalImg = document.getElementById('modal-img');
        const closeModal = document.getElementById('close-modal');

        const historyModal = document.getElementById('history-modal');
        const closeHistoryModal = document.getElementById('close-history-modal');
        const historyCarousel = document.getElementById('history-carousel');

        function renderHistoryCarousel() {
            historyCarousel.innerHTML = '';
            groupHistoryImages.forEach((imgObj, index) => {
                const item = document.createElement('div');
                item.className = 'history-item';
                item.style.animationDelay = `${index * 0.15}s`;
                item.innerHTML = `
                    <div class="history-image-frame">
                        <img src="${imgObj.url}" alt="Recuerdo de Terreta" loading="lazy">
                    </div>
                    <div class="history-date">${imgObj.dateStr}</div>
                `;
                historyCarousel.appendChild(item);
            });
        }

        userAvatar.addEventListener('click', () => {
            if (!userSelect.value) {
                if (groupHistoryImages.length > 0) {
                    renderHistoryCarousel();
                    historyModal.classList.add('open');
                } else {
                    showToast('No hay historia en el baúl todavía.');
                }
            } else if (userAvatar.src && userAvatar.src !== 'https://via.placeholder.com/64') {
                imageModal.classList.add('open');
                modalImg.src = userAvatar.src;
            }
        });

        closeModal.addEventListener('click', () => {
            imageModal.classList.remove('open');
        });

        closeHistoryModal.addEventListener('click', () => {
            historyModal.classList.remove('open');
        });

        // Close on background click
        window.addEventListener('click', (e) => {
            if (e.target === imageModal) {
                imageModal.classList.remove('open');
            }
            if (e.target === historyModal) {
                historyModal.classList.remove('open');
            }
        });

        // Fetch and render other widget data
        fetchTitleHolders();
        fetchUpcomingPlans();
        fetchPabloQuotes();
    }

    // --- WIDGET DATA FETCHING ---
    async function fetchTitleHolders() {
        const { data, error } = await supabaseClient
            .from('title_holders')
            .select('*')
            .order('date_achieved', { ascending: false });

        if (error) {
            console.error('Error fetching title holders:', error);
            return;
        }

        leaderboardList.innerHTML = ''; // Clear existing
        data.forEach(record => {
            const listItem = document.createElement('li');
            listItem.textContent = `${record.title} - ${record.holder} (${record.date_achieved})`;
            leaderboardList.appendChild(listItem);
        });
    }

    async function fetchUpcomingPlans() {
        const { data, error } = await supabaseClient
            .from('upcoming_plans')
            .select('*')
            .order('event_date', { ascending: true });

        if (error) {
            console.error('Error fetching upcoming plans:', error);
            return;
        }

        calendarView.innerHTML = ''; // Clear existing
        data.forEach(event => {
            const eventElement = document.createElement('div');
            eventElement.className = 'calendar-event';
            eventElement.innerHTML = `
                <p>${new Date(event.event_date).toLocaleDateString('es-ES')}: ${event.title}</p>
                <p class="event-creator">Añadido por: ${event.created_by}</p>
            `;
            calendarView.appendChild(eventElement);
        });
    }

    async function fetchPabloQuotes() {
        const { data, error } = await supabaseClient
            .from('pablo_quotes')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error fetching Pablo quotes:', error);
            return;
        }

        pabloQuotesFeed.innerHTML = ''; // Clear existing
        data.forEach(item => {
            const quoteElement = document.createElement('div');
            quoteElement.className = 'quote-item';
            quoteElement.innerHTML = `<p>${item.quote}</p>`;
            pabloQuotesFeed.appendChild(quoteElement);
        });
    }

    if (addEventForm) {
        addEventForm.addEventListener('submit', async (event) => {
            event.preventDefault();

            const currentUser = localStorage.getItem('currentUser');
            if (!currentUser) {
                alert('¡Por favor, selecciona tu nombre de la lista desplegable primero!');
                return;
            }

            const titleInput = document.getElementById('event-title');
            const dateInput = document.getElementById('event-date');

            const newEvent = {
                title: titleInput.value,
                event_date: dateInput.value,
                created_by: currentUser
            };

            const { error } = await supabaseClient
                .from('upcoming_plans')
                .insert([newEvent]);

            if (error) {
                console.error('Error adding event:', error);
                alert('Error al añadir el evento.');
            } else {
                alert('¡Evento añadido!');
                titleInput.value = '';
                dateInput.value = '';
                fetchUpcomingPlans(); // Refresh the calendar view
            }
        });
    }

    initializeApp();
});