# ⚡ Socoteco Bill Drafter & Calculator ⚡

Welcome to **Socoteco Bill Drafter**, a highly automated and AI-enhanced utility for parsing, calculating, and detailing electricity bills for customers of the **South Cotabato II Electric Cooperative, Inc. (SOCOTECO II)** in the Philippines. 🇵🇭🔌

This repository brings together a backend Python scraper that leverages the power of Gemini/Antigravity (`agy` CLI) to parse rates directly from official images, combined with an interactive, modern natural language frontend for instant consumer estimations.

## 🚀 Key Features

- **🤖 AI-Powered Rates Scraper (`app.py`)**: Scrapes the SOCOTECO II rates website. If CSS selectors fail, it dynamically falls back to an LLM-based HTML parser.
- **👁️ Intelligent Image Processing**: Downloads the official rate sheet infographic and runs it through the `agy` vision/data parser to structure complex tariff tables into clean, machine-readable JSON.
- **📂 Auto-Structured Database (`front-end/rates/`)**: Maintains JSON records of monthly utility rates (e.g., `july.json`) for seamless frontend consumption.
- **💻 Natural Language Web GUI**: Conversational user interface that allows consumers to type readings naturally.
- **🧾 Complete Itemized Receipt**: Generates a detailed itemized breakdown mirroring the physical utility bill layout, including Generation, Transmission, Distribution, System Loss, Universal Charges, and VAT components.
- **📸 Receipt to PNG Exporter**: Built-in screenshot generator to download the receipt instantly to your device.
- **🕒 Even-Day Automated Scraping (`run_scraper.bat`)**: Ready-to-go task scheduling script that safely executes on even-numbered calendar days.
- **🔄 Auto-Git Sync**: Automatically commits and pushes newly extracted rates database changes directly to GitHub!

## 📁 Repository Structure

```tree
socoteco/
├── app.py                  # 🐍 Python CLI rate scraper, AI parser, and Git synchronizer
├── billing_template.xlsx   # 📊 Reference spreadsheet mapping the physical bill calculation
├── run_scraper.bat         # ⚙️ Batch script scheduler (runs on even days only)
├── requirements.txt        # 📦 Python project dependencies
├── job_boot.log            # 📝 Execution log file for automated scheduler runs
└── front-end/              # 🌐 Single Page Application UI
    ├── index.html          # 🖥️ Main interactive web view
    ├── scripts.js          # 🧠 Client-side calculator and fuzzy match engine
    ├── style.css           # 🎨 User interface styles (Clean, Responsive & Modern)
    ├── assets/             # 🔤 Google Sans & Clash Display fonts, SVGs
    └── rates/              # 🗃️ Monthly rates JSON database (e.g., july.json)
```

## 🔧 Installation & Local Setup

### 1. Prerequisites
Ensure you have the following installed on your machine:
* Python 3.10+
* Git
* Antigravity CLI (`agy`) configured on your system path (required for scraper AI processing)

### 2. Setting Up the Environment
Clone the repository and set up a Python virtual environment:
```bash
git clone https://github.com/AceBurgundy/Socoteco-Bill-Drafter.git
cd Socoteco-Bill-Drafter

# Create virtual environment
python -m venv env

# Activate environment
# On Windows:
.\env\Scripts\activate
# On macOS/Linux:
source env/bin/activate

# Install required dependencies
pip install -r requirements.txt
```

### 3. Scraping Rates
To trigger the scraper manually and fetch the latest billing rates:
```bash
python app.py --scrape-billing-data
```

### 4. Running the Web App
Simply open the frontend `index.html` directly in any web browser, or serve it using a lightweight local web server:
```bash
# Python quick HTTP server
python -m http.server 8000
```
Then navigate to `http://localhost:8000/front-end/` in your web browser.

## ⚙️ How the Automated Scraper Works

```mermaid
graph TD
    A[run_scraper.bat Triggered] --> B{Is Day Even?}
    B -- No --> C[Log Skip & Exit]
    B -- Yes --> D[Run app.py Scraper]
    D --> E[Check Current/Next Month Rates Page]
    E --> F[Extract Rate Sheet Image URL]
    F --> G[Download Image]
    G --> H[Pass Image to agy Vision Parser]
    H --> I[Save structured JSON to front-end/rates/]
    I --> J{New rate generated?}
    J -- Yes --> K[Git Commit & Push changes]
    J -- No --> L[End Process]
```

1. **Date Check**: `run_scraper.bat` checks if the current calendar day is an even number.
2. **Web Scraping**: `app.py` queries `https://www.socoteco2.com/rates/` for the current and upcoming month.
3. **AI Extraction**: If standard selectors fail, it sends the raw HTML to `agy` to resolve the rate sheet URL.
4. **Data Extraction**: The rate sheet image is run through `agy` with custom parsing instructions to extract precise tariff values.
5. **Git Synchronization**: If new files are created, the script stages, commits, and pushes them to the repository remote main.

## 👨‍💻 Author & Support

Developed with ❤️ by:
* **Author**: AceBurgundy
* **Email**: [Samadriansabalo99@gmail.com](mailto:Samadriansabalo99@gmail.com)

If you find this project useful or want to collaborate, feel free to drop an email or submit a pull request! 🌟
