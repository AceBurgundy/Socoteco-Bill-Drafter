/** @type {Record<string, any>} */
const ratesDataCache = {};

/**
 * Connection connectionClasses mapping to the JSON schema nested paths.
 */
const connectionClasses = [
    { id: "residential", label: "Residential", path: ["Power Rate Billing", "Residential"] },
    { id: "low_commercial", label: "Low Voltage Commercial Business", path: ["Power Rate Billing", "Low Voltage", "Commercial"] },
    { id: "low_pub_bldg", label: "Low Voltage Public Building", path: ["Power Rate Billing", "Low Voltage", "Pub. Bldg."] },
    { id: "low_industrial", label: "Low Voltage Industrial", path: ["Power Rate Billing", "Low Voltage", "Industrial"] },
    { id: "low_st_light", label: "Low Voltage Street Light", path: ["Power Rate Billing", "Low Voltage", "St. Light"] },
    { id: "high_commercial", label: "High Voltage Commercial Business", path: ["Power Rate Billing", "High Voltage", "Commercial"] },
    { id: "high_pub_bldg", label: "High Voltage Public Building", path: ["Power Rate Billing", "High Voltage", "Pub. Bldg."] },
    { id: "high_industrial", label: "High Voltage Industrial", path: ["Power Rate Billing", "High Voltage", "Industrial"] }
];

/**
 * Mapper that maps receipt names to the new schema keys.
 */
const rateKeysMapper = {
    "GENERATION SYSTEM CHARGE": "Generation Charge per kWh",
    "PWRACT (RESIDENTIAL ONLY)": "Power Act Reduction per kWh",
    "TRANSMISSION SYSTEM CHARGE": "Transmission System Charge per kWh",
    "ANCILLARY SERVICES SYSTEM CHARGE": "Ancillary Services System Charge per kWh",
    "SYSTEM LOSS CHARGE": "System Loss per kWh",
    "DISTRIBUTION SYSTEM CHARGE": "Distribution System Charge per kWh",
    "SUPPLY SYSTEM CHARGE": "Supply System Charge per kWh",
    "METERING RETAIL CUSTOMER CHARGE": "Retail Customer Charge per month per customer (Metering)",
    "METERING SUPPLY SYSTEM CHARGE": "Metering System Charge per kWh",
    "REINVESTMENT FUND FOR SUSTAINABLE CAPITAL EXPENDITURES": "Capital Expenditures (RFSC) per kWh",
    "S.C. (Discount) Subsidy": "Senior Citizen Discount Subsidy per kWh",
    "LIFELINE RATE (Disc.)/Subsidy": "Lifeline Rate Subsidy per kWh",
    "MISSIONARY ELEC. CHARGE": "Missionary Electrification per kWh",
    "ENVIRONMENTAL SHARE CHARGE": "Environmental Charges per kWh",
    "NPC STRANDED DEBTS": "UC - Stranded Debts per kWh",
    "FIT-ALL": "FIT-All per kWh",
    "GENERATION VAT": "Generation per kWh (Value Added Tax)",
    "TRANSMISSION VAT": "Transmission per kWh (Value Added Tax)",
    "ANCILLARY SERVICES SYSTEM VAT": "Ancillary Services per kWh (Value Added Tax)",
    "SYSTEM LOSS VAT": "System Loss per kWh (Value Added Tax)",
    "DISTRIBUTION FIX VAT": "Fixed Distribution per customer (Value Added Tax)",
    "DISTRIBUTION SYSTEM/DEMAND VAT": "Distribution per kWh (Value Added Tax)"
};


/**
 * Define Excel Template Structure for JS calculation (Mirrors Physical Bill).
 * @type {Array<{category: string, items: Array<string>}>}
 */
const billStructure = [
    {
        category: "Generation and Transmission Revenues",
        items: [
            "GENERATION SYSTEM CHARGE",
            "PWRACT (RESIDENTIAL ONLY)",
            "TRANSMISSION SYSTEM CHARGE",
            "ANCILLARY SERVICES SYSTEM CHARGE",
            "SYSTEM LOSS CHARGE"
        ]
    },
    {
        category: "Distribution Revenues",
        items: [
            "DISTRIBUTION SYSTEM CHARGE",
            "SUPPLY SYSTEM CHARGE",
            "METERING RETAIL CUSTOMER CHARGE",
            "METERING SUPPLY SYSTEM CHARGE"
        ],
        extraItems: [
            "REINVESTMENT FUND FOR SUSTAINABLE CAPITAL EXPENDITURES"
        ]
    },
    {
        category: "Other Charges",
        items: [
            "S.C. (Discount) Subsidy",
            "LIFELINE RATE (Disc.)/Subsidy"
        ]
    },
    {
        category: "Universal Charges",
        items: [
            "MISSIONARY ELEC. CHARGE",
            "ENVIRONMENTAL SHARE CHARGE",
            "NPC STRANDED DEBTS",
            "FIT-ALL"
        ]
    },
    {
        category: "Value Added Tax",
        items: [
            "GENERATION VAT",
            "TRANSMISSION VAT",
            "ANCILLARY SERVICES SYSTEM VAT",
            "SYSTEM LOSS VAT",
            "DISTRIBUTION FIX VAT",
            "DISTRIBUTION SYSTEM/DEMAND VAT"
        ]
    }
];

/**
 * Helper function to capitalize each word in descriptions except for conjunctions/connecting words.
 * @param {string} str - The description string to format.
 * @returns {string} The formatted string.
 */
function toTitleCase(str) {
    const lowercaseWords = ['and', 'or', 'of', 'for', 'the', 'a', 'in', 'to', 'with', 'by', 'on', 'at', 'from', 'but', 'as', 'nor', 'only'];
    return str
        .toLowerCase()
        .replace(/([a-zA-Z0-9\(\)\/\-\.]+)/g, (match, p1, offset) => {
            const upperMatch = match.toUpperCase();
            if (['PWRACT', 'SC', 'S.C.', 'VAT', 'NPC', 'FIT-ALL', 'RFSC', 'KWH'].includes(upperMatch)) {
                return upperMatch;
            }
            if (offset > 0 && lowercaseWords.includes(match.toLowerCase())) {
                return match.toLowerCase();
            }
            return match.charAt(0).toUpperCase() + match.slice(1);
        });
}

/**
 * Inject randomized hero text into the DOM.
 * @returns {void}
 */
function renderRandomHero() {
    /** @type {string} */
    const previousBillpresentInputUI = /* html */`
        <span class="input-group">
            <input type="number" id="previous-input" class="editable-number" value="0" min="0">
        </span>`;

    /** @type {string} */
    const currMeterInputUI = /* html */`
        <span class="input-group">
            <input type="number" id="present-input" class="editable-number" value="0" min="0">
        </span>`;

    /** @type {string} */
    const monthUI = /* html */`
        <span class="input-group">
            <div class="custom-select-wrapper">
                <div id="month-select-trigger" class="custom-select-trigger">Select Month</div>
                <div id="month-select-options" class="custom-select-options">
                    <!-- Custom options populated by initApp -->
                </div>
                <input type="hidden" id="month-select" value="">
            </div>
        </span>`;

    /** @type {string} */
    const classUI = /* html */`
        <span class="input-group">
            <div class="custom-select-wrapper">
                <div id="class-select-trigger" class="custom-select-trigger">Select Class</div>
                <div id="class-select-options" class="custom-select-options">
                    <!-- Class options populated by initApp -->
                </div>
                <input type="hidden" id="class-select" value="">
            </div>
        </span>`;

    /** @type {string} */
    const submitButton = /* html */`
        <button id="generate-button" class="submit-button" aria-label="Process Bill">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" id="right-arrow"><path d="M22.707,12.707a1,1,0,0,0,0-1.414l-6-6a1,1,0,0,0-1.414,1.414L19.586,11H2a1,1,0,0,0,0,2H19.586l-4.293,4.293a1,1,0,0,0,1.414,1.414Z" fill="#000000"></path></svg>
        </button>
    `;

    /** @type {Array<string>} */
    const templates = [
        `The present reading on my previous bill was ${previousBillpresentInputUI} and my current meter reading is ${currMeterInputUI}, I want to get a rough estimation for my ${monthUI} bill as a ${classUI} customer. ${submitButton}`,
        `For my ${monthUI} bill, the present reading on my previous bill was ${previousBillpresentInputUI} and the current meter reading is ${currMeterInputUI}. My connection class is ${classUI}. ${submitButton}`,
        `My meter shows a current meter reading of ${currMeterInputUI} (the present reading on my previous bill was ${previousBillpresentInputUI}) for the month of ${monthUI} under a ${classUI} connection. ${submitButton}`
    ];

    /** @type {number} */
    const randomIndex = Math.floor(Math.random() * templates.length);
    document.getElementById('hero-section').innerHTML = templates[randomIndex];
}

/**
 * Initialize the application by fetching the rates data for the current and next month,
 * then rendering the text and attaching event listeners.
 * @returns {Promise<void>}
 */
async function initApp() {
    /** @type {HTMLElement} */
    const heroSection = document.getElementById('hero-section');
    if (heroSection) heroSection.style.opacity = '0'; // Hide initially

    /** @type {Array<string>} */
    const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    
    /** @type {boolean} */
    let foundAny = false;

    // 1. Fetch data for all months silently before rendering anything
    for (const monthName of months) {
        try {
            /** @type {Response} */
            const response = await fetch(`./rates/${monthName}.json`); 
            if (response.ok) {
                /** @type {*} */ 
                const data = await response.json();
                ratesDataCache[monthName] = data;
                foundAny = true;
            }
        } catch (error) {
            // Silently ignore failures as not all months are expected to have json rates files
        }
    }

    // If rates directory is empty/no data found, replace the entire screen with "Rate data is missing"
    if (!foundAny) {
        document.body.innerHTML = '<div class="missing-rates-screen">Rate data is missing</div>';
        return;
    }

    // 2. Render Hero UI now that data is ready
    renderRandomHero();

    // 3. Grab freshly created DOM elements
    /** @type {HTMLInputElement} */
    const selectInputElement = document.getElementById('month-select');
    /** @type {HTMLElement} */
    const selectTrigger = document.getElementById('month-select-trigger');
    /** @type {HTMLElement} */
    const selectOptionsContainer = document.getElementById('month-select-options');
    
    /** @type {HTMLInputElement} */
    const classSelectInputElement = document.getElementById('class-select');
    /** @type {HTMLElement} */
    const classSelectTrigger = document.getElementById('class-select-trigger');
    /** @type {HTMLElement} */
    const classSelectOptionsContainer = document.getElementById('class-select-options');

    /** @type {HTMLElement} */
    const previousInput = document.getElementById('previous-input');
    /** @type {HTMLElement} */
    const presentInput = document.getElementById('present-input');
    /** @type {HTMLButtonElement} */
    const generateButton = document.getElementById('generate-button');

    // 4. Populate Month Dropdown Options with only the found months
    selectOptionsContainer.innerHTML = '';
    let firstMonth = '';
    for (const monthName in ratesDataCache) {
        if (!firstMonth) firstMonth = monthName;
        /** @type {HTMLElement} */
        const optionDiv = document.createElement('div');
        optionDiv.className = 'custom-option';
        optionDiv.dataset.value = monthName;
        optionDiv.textContent = monthName.charAt(0).toUpperCase() + monthName.slice(1);
        
        optionDiv.addEventListener('click', event => {
            selectInputElement.value = monthName;
            selectTrigger.textContent = optionDiv.textContent;
            selectOptionsContainer.classList.remove('open');
            selectTrigger.classList.remove('open');
            localStorage.setItem('socoteco_month', monthName);
            event.stopPropagation();
        });
        selectOptionsContainer.appendChild(optionDiv);
    }

    const savedMonth = localStorage.getItem('socoteco_month');
    const initialMonth = (savedMonth && ratesDataCache[savedMonth]) ? savedMonth : firstMonth;
    if (initialMonth) {
        selectInputElement.value = initialMonth;
        selectTrigger.textContent = initialMonth.charAt(0).toUpperCase() + initialMonth.slice(1);
    }

    // Toggle dropdown for month
    selectTrigger.addEventListener('click', event => {
        selectOptionsContainer.classList.toggle('open');
        selectTrigger.classList.toggle('open');
        event.stopPropagation();
    });

    // Populate Class Dropdown Options
    classSelectOptionsContainer.innerHTML = '';
    connectionClasses.forEach(item => {
        const optionDiv = document.createElement('div');
        optionDiv.className = 'custom-option';
        optionDiv.dataset.value = item.id;
        optionDiv.textContent = item.label;
        
        optionDiv.addEventListener('click', event => {
            classSelectInputElement.value = item.id;
            classSelectTrigger.textContent = item.label;
            classSelectOptionsContainer.classList.remove('open');
            classSelectTrigger.classList.remove('open');
            localStorage.setItem('socoteco_class', item.id);
            event.stopPropagation();
        });
        classSelectOptionsContainer.appendChild(optionDiv);
    });

    const savedClass = localStorage.getItem('socoteco_class');
    const initialClass = (savedClass && connectionClasses.find(c => c.id === savedClass)) ? savedClass : 'residential';
    if (initialClass) {
        classSelectInputElement.value = initialClass;
        const matched = connectionClasses.find(c => c.id === initialClass);
        classSelectTrigger.textContent = matched ? matched.label : 'Residential';
    }

    // Toggle dropdown for class
    classSelectTrigger.addEventListener('click', event => {
        classSelectOptionsContainer.classList.toggle('open');
        classSelectTrigger.classList.toggle('open');
        event.stopPropagation();
    });

    // Close dropdowns when clicking outside
    document.addEventListener('click', () => {
        if (selectOptionsContainer) selectOptionsContainer.classList.remove('open');
        if (selectTrigger) selectTrigger.classList.remove('open');
        if (classSelectOptionsContainer) classSelectOptionsContainer.classList.remove('open');
        if (classSelectTrigger) classSelectTrigger.classList.remove('open');
    });

    // 5. Bind Event Listeners
    const setupNumericInput = (element) => {
        if (!element) return;
        
        const adjustWidth = () => {
            const val = element.value || '0';
            element.style.width = Math.max(2, val.length) + 'ch';
        };

        element.addEventListener('keydown', function(event) {
            // previousent sign/exponential characters
            if (['event', 'event', '+', '-', '.'].includes(event.key)) {
                event.previousentDefault();
            }
        });

        element.addEventListener('input', function() {
            if (element.value.length > 1 && element.value.startsWith('0')) {
                element.value = element.value.replace(/^0+/, '');
            }
            if (element.value === '') {
                element.value = '0';
            }
            adjustWidth();

            // Save input value to localStorage
            if (element.id === 'previous-input') {
                localStorage.setItem('socoteco_previous_reading', element.value);
            } else if (element.id === 'present-input') {
                localStorage.setItem('socoteco_present_reading', element.value);
            }
        });

        // Initialize width
        adjustWidth();
    };

    // Load saved readings if they exist
    const savedprevious = localStorage.getItem('socoteco_previous_reading');
    const savedpresent = localStorage.getItem('socoteco_present_reading');
    if (savedprevious !== null && previousInput) {
        previousInput.value = savedprevious;
    }
    if (savedpresent !== null && presentInput) {
        presentInput.value = savedpresent;
    }

    setupNumericInput(previousInput);
    setupNumericInput(presentInput);

    generateButton.addEventListener('click', async () => {
        const previousText = document.getElementById('previous-input').value;
        const presentText = document.getElementById('present-input').value;
        
        const previousReading = parseFloat(previousText);
        const presentReading = parseFloat(presentText);
        const month = document.getElementById('month-select').value;
        const classId = document.getElementById('class-select').value;
        
        if (isNaN(previousReading) || previousReading < 0) {
            alert("Please enter a valid previous reading.");
            document.getElementById('previous-input').focus();
            return;
        }
        if (isNaN(presentReading) || presentReading < 0) {
            alert("Please enter a valid current reading.");
            document.getElementById('present-input').focus();
            return;
        }
        
        const kilowattHours = presentReading - previousReading;
        
        if (kilowattHours < 0) {
            alert("Current meter reading cannot be less than previous reading.");
            document.getElementById('present-input').focus();
            return;
        }
        if (kilowattHours === 0) {
            alert("Current usage is 0 kWh. Please enter a current reading higher than the previous reading.");
            document.getElementById('present-input').focus();
            return;
        }

        /** @type {HTMLElement} */
        const processingTextElement = document.getElementById('processing-text');
        
        heroSection.style.display = 'none';
        processingTextElement.style.display = 'block';
        
        /** @type {string} */
        const targetText = "Processing...";
        processingTextElement.innerText = "";
        
        // Typewriter effect forwards
        for (let index = 0; index < targetText.length; index++) {
            await new Promise(resolve => setTimeout(resolve, 60));
            processingTextElement.innerText += targetText[index];
        }
        
        await new Promise(resolve => setTimeout(resolve, 400));
        
        // Typewriter effect backwards
        while (processingTextElement.innerText.length > 0) {
            await new Promise(resolve => setTimeout(resolve, 30));
            processingTextElement.innerText = processingTextElement.innerText.slice(0, -1);
        }

        processingTextElement.style.display = 'none';
        generateReceipt(kilowattHours, month, classId);
    });

    // Setup Info Modal functionality
    const infoBtn = document.getElementById('info-button');
    const infoModal = document.getElementById('info-modal');
    const closeModal = document.querySelector('.close-modal');

    if (infoBtn && infoModal) {
        infoBtn.addEventListener('click', () => {
            infoModal.classList.add('open');
        });
    }

    if (closeModal && infoModal) {
        const handleClose = () => {
            infoModal.classList.add('closing');
            setTimeout(() => {
                infoModal.classList.remove('open');
                infoModal.classList.remove('closing');
            }, 350); // Matches the fadeOut/slideOut duration (350ms)
        };

        closeModal.addEventListener('click', handleClose);
        
        window.addEventListener('click', event => {
            if (event.target === infoModal) {
                handleClose();
            }
        });
    }

    // 6. Reveal the fully populated block
    if (heroSection) heroSection.style.opacity = '1';

    // Automatically focus the input after a short delay
    if (presentInput) setTimeout(() => presentInput.focus(), 500);
}

/**
 * Perform a recursive fuzzy search within the loaded JSON to extract a specific rate.
 * @param {string} targetKey - The billing item key being searched for.
 * @param {*} data - The JSON object or array to search within.
 * @returns {number|null} The matched numerical rate value, or null if no valid match is found.
 */
function extractRate(targetKey, data) {
    /** @type {Record<string, Array<string>>} */
    const aliases = {
        "pwract (residential only)": ["power act reduction"],
        "reinvestment fund for sustainable capital expenditures": ["capital expenditures", "rfsc"],
        "s.c. (discount) subsidy": ["senior citizen discount"],
        "missionary elec. charge": ["missionary electrification"],
        "npc stranded debts": ["uc - stranded debts", "uc stranded debts"],
        "distribution system/demand vat": ["distribution per kwh", "distribution vat", "fixed distribution"],
        "fit-all": ["fit-all", "fit all"],
        "metering retail customer charge": ["metering customer charge per month"],
        "metering supply system charge": ["metering system charge per kwh"]
    };

    /**
     * @param {string} inputString - String to normalize.
     * @returns {string} Normalized lowercased string.
     */
    const normalize = (inputString) => inputString.toLowerCase().trim();
    
    /** @type {string} */
    const target = normalize(targetKey);

    /** @type {Array<string>} */
    const searchTargets = [target];
    if (aliases[target]) {
        searchTargets.push(...aliases[target]);
    }

    /**
     * @param {string} inputString - The string to tokenize.
     * @returns {Array<string>} A list of significant tokens.
     */
    const getTokens = (inputString) => {
        return inputString.toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter(word => word.length > 2 && !['per', 'kwh', 'demand', 'month', 'only', 'system', 'charge'].includes(word));
    };

    /** @type {number|null} */
    let bestMatch = null;
    
    /** @type {number} */
    let highestScore = 0;

    /**
     * @param {*} node - The current node in the recursive search.
     * @returns {void}
     */
    function search(node) {
        if (typeof node === 'object' && node !== null) {
            for (let key in node) {
                /** @type {*} */ 
                const nodeValue = node[key];
                
                /** @type {string} */
                const normalizedKey = normalize(key);
                
                if (searchTargets.includes(normalizedKey)) {
                    /** @type {number} */
                    const parsedValue = parseFloat(nodeValue);
                    if (!isNaN(parsedValue)) {
                        bestMatch = parsedValue;
                        highestScore = 1.0;
                        return;
                    }
                }

                /** @type {Array<string>} */
                const keyTokens = getTokens(key);
                
                for (let searchTarget of searchTargets) {
                    /** @type {Array<string>} */
                    const targetTokens = getTokens(searchTarget);
                    
                    if (targetTokens.length === 0 || keyTokens.length === 0) continue;

                    /** @type {Array<string>} */
                    const intersection = targetTokens.filter(token => keyTokens.includes(token));
                    
                    /** @type {Set<string>} */
                    const union = new Set([...targetTokens, ...keyTokens]);
                    
                    /** @type {number} */
                    const score = intersection.length / union.size;

                    if (score > highestScore) {
                        /** @type {number} */
                        const parsedValue = parseFloat(nodeValue);
                        if (!isNaN(parsedValue)) {
                            highestScore = score;
                            bestMatch = parsedValue;
                        }
                    }
                }

                if (typeof nodeValue === 'object' && nodeValue !== null) {
                    search(nodeValue);
                    if (highestScore === 1.0) return;
                }
            }
        } else if (Array.isArray(node)) {
            for (let item of node) {
                search(item);
                if (highestScore === 1.0) return;
            }
        }
    }

    search(data);
    return highestScore >= 0.5 ? bestMatch : null;
}

/**
 * Format numerical amount to Philippine Peso format.
 * @param {number|string} amountToFormat - The number to format.
 * @returns {string} The formatted string.
 */
function formatMoney(amountToFormat) {
    return parseFloat(amountToFormat).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Calculate totals and generate receipt elements based on kilowatt-hour usage and active month rates.
 * @param {number} kilowattHours - The inputted kilowatt-hour consumption.
 * @param {string} month - The selected month string.
 * @returns {void}
 */
function generateReceipt(kilowattHours, month, classId) {
    /** @type {*} */ 
    const fullData = ratesDataCache[month];
    
    // Find connection class details
    const connectionClass = connectionClasses.find(c => c.id === classId) || connectionClasses[0];
    
    // Navigate data path
    let data = fullData;
    if (connectionClass && connectionClass.path) {
        for (const pathKey of connectionClass.path) {
            if (data && data[pathKey] !== undefined) {
                data = data[pathKey];
            } else {
                data = null;
                break;
            }
        }
    }
    
    if (!data) {
        data = fullData; // Fallback to root object if nested path is not found
    }
    
    /** @type {HTMLElement} */
    const itemsContainer = document.getElementById('receipt-items');
    itemsContainer.innerHTML = '';
    
    document.getElementById('receipt-date').innerText = /* html */`${month.charAt(0).toUpperCase() + month.slice(1)} `;
    document.getElementById('receipt-kwh').innerText = /* html */`${kilowattHours} kWh`;

    // Render table headers for desktop view
    const tableHeader = document.createElement('div');
    tableHeader.className = 'receipt-table-header';
    tableHeader.innerHTML = /* html */`
        <span>Description</span>
        <div class="receipt-table-header-cols">
            <span>Unit Cost</span>
            <span>Quantity</span>
            <span>Amount</span>
        </div>
    `;
    itemsContainer.appendChild(tableHeader);

    /** @type {number} */
    let grandTotalSum = 0;

    billStructure.forEach(section => {
        /** @type {number} */
        let sectionTotal = 0;
        
        /** @type {boolean} */
        let hasItems = false;
        
        /** @type {HTMLElement} */
        const groupContainer = document.createElement('div');
        groupContainer.className = 'receipt-group';

        /** @type {HTMLElement} */
        const sectionTitle = document.createElement('h3');
        sectionTitle.className = 'receipt-group-title';
        sectionTitle.innerText = toTitleCase(section.category);
        groupContainer.appendChild(sectionTitle);
        
        /** @type {HTMLElement} */
        const itemsContainerElement = document.createElement('div');
        itemsContainerElement.className = 'group-items-container';

        section.items.forEach(itemString => {
            /** @type {number|null} */
            let rate = null;
            const mappedKey = rateKeysMapper[itemString] || itemString;

            if (itemString === "GENERATION SYSTEM CHARGE") {
                const genKey = "Generation Charge per kWh";
                const baseGenerationCharge = extractRate(genKey, data) || extractRate("GENERATION SYSTEM CHARGE", data) || 0;
                
                const promptPaymentDiscount = extractRate("PPD Incentive per kWh", data) || 0;
                
                if (baseGenerationCharge !== 0) {
                    rate = baseGenerationCharge + promptPaymentDiscount; 
                }
            } else if (itemString === "DISTRIBUTION FIX VAT") {
                rate = extractRate(mappedKey, data) || extractRate(itemString, data);
                if (rate === null) rate = 0.60; // Fallback to template default
            } else {
                rate = extractRate(mappedKey, data) || extractRate(itemString, data);
            }

            if (rate !== null && !isNaN(parseFloat(rate))) {
                hasItems = true;
                
                // Identify fixed charges with no quantity (where unit cost = actual amount)
                const isFixed = itemString.includes("CUSTOMER CHARGE") || itemString.includes("FIX VAT") || itemString.includes("FIXED") || itemString.includes("FIX");
                
                const qty = isFixed ? null : kilowattHours;
                const amount = isFixed ? parseFloat(rate) : kilowattHours * parseFloat(rate);
                sectionTotal += amount;
                
                const qtyDisplay = isFixed ? '-' : qty;
                
                /** @type {HTMLElement} */
                const row = document.createElement('div');
                row.className = 'receipt-item-row';
                row.innerHTML = /* html */`
                    <span class="col-desc">${toTitleCase(itemString)}</span>
                    <div class="col-details">
                        <span class="col-unit">₱${formatMoney(rate)}</span>
                        <span class="col-qty">${qtyDisplay}</span>
                        <span class="col-amount">₱${formatMoney(amount)}</span>
                    </div>
                `;
                itemsContainerElement.appendChild(row);
            }
        });

        if (hasItems) {
            groupContainer.appendChild(itemsContainerElement);
            grandTotalSum += sectionTotal;
            
            /** @type {HTMLElement} */
            const subtotalRow = document.createElement('div');
            subtotalRow.className = 'group-subtotal-row';
            subtotalRow.innerHTML = /* html */`<span>Subtotal</span><span>₱${formatMoney(sectionTotal)}</span>`;
            groupContainer.appendChild(subtotalRow);
            
            // Render extraItems below subtotal (adds to grandTotalSum directly, not sectionTotal)
            if (section.extraItems) {
                /** @type {HTMLElement} */
                const extraContainer = document.createElement('div');
                extraContainer.className = 'group-items-container extra-items-container';
                extraContainer.style.marginTop = '8px';
                
                section.extraItems.forEach(itemString => {
                    const mappedKey = rateKeysMapper[itemString] || itemString;
                    const rate = extractRate(mappedKey, data) || extractRate(itemString, data);
                    if (rate !== null && !isNaN(parseFloat(rate))) {
                        const isFixed = itemString.includes("CUSTOMER CHARGE") || itemString.includes("FIX VAT") || itemString.includes("FIXED") || itemString.includes("FIX");
                        const qty = isFixed ? null : kilowattHours;
                        const amount = isFixed ? parseFloat(rate) : kilowattHours * parseFloat(rate);
                        grandTotalSum += amount;
                        
                        const qtyDisplay = isFixed ? '-' : qty;
                        
                        const row = document.createElement('div');
                        row.className = 'receipt-item-row';
                        row.innerHTML = /* html */`
                            <span class="col-desc">${toTitleCase(itemString)}</span>
                            <div class="col-details">
                                <span class="col-unit">₱${formatMoney(rate)}</span>
                                <span class="col-qty">${qtyDisplay}</span>
                                <span class="col-amount">₱${formatMoney(amount)}</span>
                            </div>
                        `;
                        extraContainer.appendChild(row);
                    }
                });
                groupContainer.appendChild(extraContainer);
            }
            
            itemsContainer.appendChild(groupContainer);
        }
    });

    // Check if new "Total Rate per kWh after taxes" exists in the JSON data.
    // If it does, we calculate the total bill directly from it.
    // Otherwise we fall back to the sum of the elements (grandTotalSum).
    const totalRateAfterTaxes = extractRate("Total Rate per kWh after taxes", data);
    
    let displayTotal = grandTotalSum;
    if (totalRateAfterTaxes !== null && !isNaN(parseFloat(totalRateAfterTaxes))) {
        displayTotal = kilowattHours * parseFloat(totalRateAfterTaxes);
    }

    document.getElementById('receipt-total').innerText = /* html */`₱${formatMoney(displayTotal)}`;
    document.getElementById('receipt-section').style.display = 'flex';
    document.body.classList.add('receipt-mode');
}

/**
 * Capture and download the receipt UI block as a PNG image.
 * @returns {void}
 */
function downloadReceipt() {
    /** @type {HTMLElement} */
    const target = document.getElementById('receipt-capture');
    
    /** @type {string} */
    const originalShadow = target.style.boxShadow;
    target.style.boxShadow = 'none';
    
    html2canvas(target, { scale: 2, backgroundColor: '#f0f0f2' }).then(canvas => {
        target.style.boxShadow = originalShadow;
        
        /** @type {HTMLAnchorElement} */
        const link = document.createElement('a');
        link.download = /* html */`Electricity_Bill_${Date.now()}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    });
}

// Start sequence when page loads
window.onload = initApp;