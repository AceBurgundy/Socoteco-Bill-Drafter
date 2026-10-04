import argparse
import subprocess
import json
import sys
import tempfile
import requests
import os
from typing import Any
from bs4 import BeautifulSoup

import datetime
import calendar

# Global directory for storing downloaded rates
rates_directory: str = os.path.join(os.getcwd(), "front-end", "rates")

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8") # type: ignore


def git_push_all(commit_message: str, remote: str = "origin", branch: str = "master", *, force: bool = False) -> None:
    """
    Stage every change, commit with the supplied message, and push to the
    specified remote/branch.

    Parameters
    ----------
    commit_message : str
        The commit message to use.
    remote : str, optional
        Remote name (default ``"origin"``).
    branch : str, optional
        Branch to push (default ``"master"``).
    force : bool, optional
        If ``True``, push with ``--force`` (use with care).

    Raises
    ------
    subprocess.CalledProcessError
        Propagates any git command failure.
    """
    def _run(*args: str) -> None:
        subprocess.run(
            ["git", *args],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
        )

    # Stage all modifications (new, modified, deleted)
    _run("add", "-A")

    # Check if there are staged changes before committing
    status = subprocess.run(
        ["git", "diff", "--cached", "--quiet"],
        capture_output=True,
    )
    if status.returncode == 0:
        print("No staged changes to commit.")
        return

    # Commit with the provided message
    _run("commit", "-m", commit_message)

    # Push to the remote branch
    push_command = ["push", remote, branch]

    if force:
        push_command.append("--force")

    _run(*push_command)


def get_target_months() -> list[tuple[str, int]]:
    """
    Calculate the previous, current, and next month/year combinations relative to today.

    Returns
    -------
    list[tuple[str, int]]
        A list of tuples, each containing the lowercased month name and the corresponding year.
    """
    today: datetime.date = datetime.date.today()
    targets: list[tuple[str, int]] = []
    
    for offset in [-1, 0, 1]:
        month_index: int = today.month + offset
        year: int = today.year
        if month_index < 1:
            month_index += 12
            year -= 1
        elif month_index > 12:
            month_index -= 12
            year += 1
        month_name: str = calendar.month_name[month_index].lower()
        targets.append((month_name, year))
    return targets


def get_current_month_year() -> tuple[str, int]:
    """
    Retrieve the current month and year.

    Returns
    -------
    tuple[str, int]
        A tuple containing the lowercased current month name and the current year.
    """
    today: datetime.date = datetime.date.today()
    current_month_name: str = calendar.month_name[today.month].lower()
    return current_month_name, today.year


def get_next_month_year() -> tuple[str, int]:
    """
    Calculate the upcoming month and year relative to the current date.

    Returns
    -------
    tuple[str, int]
        A tuple containing the lowercased next month name and the corresponding year.
    """
    today: datetime.date = datetime.date.today()
    next_month_number: int
    next_year: int
    
    # Wrap around to January of the next year if the current month is December
    if today.month == 12:
        next_month_number = 1
        next_year = today.year + 1
    else:
        next_month_number = today.month + 1
        next_year = today.year
        
    next_month_name: str = calendar.month_name[next_month_number].lower()
    return next_month_name, next_year


def is_404(url: str) -> bool:
    """
    Check if a given URL returns an HTTP 404 Not Found status.

    Parameters
    ----------
    url : str
        The URL to verify.

    Returns
    -------
    bool
        True if the URL returns a 404 status code, False otherwise.
    """
    try:
        response: requests.Response = requests.head(url, allow_redirects=True, timeout=10)
        # Fallback to GET request if HEAD method is not allowed
        if response.status_code == 405:
            response = requests.get(url, allow_redirects=True, timeout=10)
        return response.status_code == 404
    except requests.RequestException as request_exception:
        print(f"Error checking {url!r}: {request_exception}")
        return False


def extract_image_url_with_fallback(html_content: str, page_url: str) -> str:
    """
    Extract the billing rate image URL from HTML content, using an AI fallback if CSS fails.

    Parameters
    ----------
    html_content : str
        The raw HTML source of the page.
    page_url : str
        The base URL of the page, used to construct absolute URLs.

    Returns
    -------
    str
        The absolute URL of the billing rate image.

    Raises
    ------
    Exception
        If both the CSS selector and the agy fallback fail to find the image URL.
    """
    parsed_html: BeautifulSoup = BeautifulSoup(html_content, "html.parser")
    css_selector: str = (
        "section#blogsection > div.wrap > div.blog-section > "
        "div.blog-wrapper > div.content-wrapper > div.text > "
        "div.excerpt-wrapper > p > img:nth-of-type(2)"
    )
    
    try:
        # Any required here: BeautifulSoup's select_one returns an untyped Tag or None
        image_tag: Any = parsed_html.select_one(css_selector)
        if image_tag:
            # Any required here: Tag.get returns untyped str, list of str, or None
            image_url_attribute: Any = image_tag.get("src")
            if image_url_attribute:
                return requests.compat.urljoin(page_url, image_url_attribute)
    except Exception as css_error:
        print(f"CSS selector parsing threw an error: {css_error}")
    

    print("CSS Selector failed to locate the image. Falling back to agy HTML parser...")

    temporary_html_path: str = ""

    try:
        with tempfile.NamedTemporaryFile(mode='w', delete=False, suffix='.html', dir=os.getcwd(), encoding='utf-8') as file_pointer:
            file_pointer.write(html_content)
            temporary_html_path = file_pointer.name

        filename = os.path.basename(temporary_html_path)
        prompt: str = (
            f"You are a web scraper. Review the HTML content in the file '{filename}' "
            "and find the source URL (src) for the main billing rates image. Return ONLY the URL string. No markdown formatting."
        )

        execution_result: subprocess.CompletedProcess[str] = subprocess.run(
            ["agy", "--print", prompt], 
            capture_output=True, text=True, check=True
        )
        
        output_url: str = execution_result.stdout.strip()
        if output_url:
            return requests.compat.urljoin(page_url, output_url)
        raise Exception("agy returned empty output.")
    except subprocess.CalledProcessError as process_error:
        raise Exception(f"agy HTML fallback failed: {process_error.stderr}")
    finally:
        if temporary_html_path and os.path.exists(temporary_html_path):
            os.remove(temporary_html_path)
            

def get_needed_rates(template_path: str = "billing_template.xlsx") -> list[str]:
    """
    Extract the rate component names that have a unit cost defined in the billing template.

    Parameters
    ----------
    template_path : str
        The file path to the billing template Excel file. Default is "billing_template.xlsx".

    Returns
    -------
    list[str]
        A list of rate component names found in the template. If the template is missing, 
        unreadable, or contains no valid rates, returns a predefined list of fallback rates.
    """
    fallback_rates: list[str] = [
        "GENERATION SYSTEM CHARGE",
        "PWRACT (RESIDENTIAL ONLY)",
        "TRANSMISSION SYSTEM CHARGE",
        "ANCILLARY SERVICES SYSTEM CHARGE",
        "SYSTEM LOSS CHARGE",
        "DISTRIBUTION SYSTEM CHARGE",
        "SUPPLY SYSTEM CHARGE",
        "METERING RETAIL CUSTOMER CHARGE",
        "METERING SUPPLY SYSTEM CHARGE",
        "REINVESTMENT FUND FOR SUSTAINABLE CAPITAL EXPENDITURES",
        "S.C. (Discount) Subsidy",
        "LIFELINE RATE (Disc.)/Subsidy",
        "MISSIONARY ELEC. CHARGE",
        "ENVIRONMENTAL SHARE CHARGE",
        "NPC STRANDED DEBTS",
        "FIT-ALL",
        "GENERATION VAT",
        "TRANSMISSION VAT",
        "ANCILLARY SERVICES SYSTEM VAT",
        "SYSTEM LOSS VAT",
        "DISTRIBUTION FIX VAT",
        "DISTRIBUTION SYSTEM/DEMAND VAT",
    ]

    # Verify if the provided template path exists before attempting to read
    if not os.path.exists(template_path):
        return fallback_rates

    try:
        from openpyxl import load_workbook # type: ignore

        workbook: Any = load_workbook(template_path, data_only=True)
        sheet: Any = workbook.active

        description_column: int | None = None
        unit_cost_column: int | None = None
        header_row: int | None = None

        # Iterate through a constrained area (top-left 19x9 grid) to locate the header columns
        row_index: int
        column_index: int
        for row_index in range(1, 20):
            for column_index in range(1, 10):
                # Any required here: Excel cell values can be of mixed types (str, int, float, None)
                cell_value: Any = sheet.cell(row=row_index, column=column_index).value
                
                if cell_value == 'DESCRIPTION':
                    description_column = column_index
                    header_row = row_index
                elif cell_value == 'UNIT COST':
                    unit_cost_column = column_index

        # Only proceed if both necessary columns and the header row were successfully identified
        if description_column and unit_cost_column and header_row:
            needed_rates: list[str] = []
            
            search_row_index: int
            for search_row_index in range(header_row + 1, sheet.max_row + 1):
                description_value: Any = sheet.cell(row=search_row_index, column=description_column).value
                unit_cost_value: Any = sheet.cell(row=search_row_index, column=unit_cost_column).value
                
                # Check that both the description exists and the unit cost is explicitly defined (not None)
                if description_value and unit_cost_value is not None:
                    description_string: str = str(description_value).strip()
                    
                    # Exclude aggregation rows such as subtotals or total bill amounts
                    if 'subtotal' not in description_string.lower() and 'current bill' not in description_string.lower():
                        needed_rates.append(description_string)
            
            # Return the dynamically extracted rates if any were found, otherwise fallback
            return needed_rates if needed_rates else fallback_rates

    except Exception as error:
        print(f"Error reading billing template: {error}")

    # Fallback return in case of any unhandled exceptions during the read process
    return fallback_rates


def parse_billing_with_agy(month: str, year: int) -> bool:
    """
    Download and parse the billing image for a specific month and year, saving it to JSON.

    Parameters
    ----------
    month : str
        The name of the month to process.
    year : int
        The year to process.

    Returns
    -------
    bool
        True if new rates were parsed and saved, False otherwise.
    """
    global rates_directory
    file_name: str = f"{month.lower()}.json"
    billing_path: str = os.path.join(rates_directory, file_name)
    
    if os.path.exists(billing_path):
        print(f"Billing data for {month} already exists.")
        return False

    def download_image(month: str, year: int, out_directory: str = ".") -> str:
        base_url: str = "https://www.socoteco2.com/rates"
        page_url: str = f"{base_url}/{month.lower()}-{year}/"

        if is_404(page_url):
            raise Exception(f"The page {page_url!r} returned HTTP 404.")

        page_response: requests.Response = requests.get(page_url, timeout=15)
        page_response.raise_for_status()
        
        image_url: str = extract_image_url_with_fallback(page_response.text, page_url)
        image_response: requests.Response = requests.get(image_url, stream=True, timeout=15)
        image_response.raise_for_status()

        filename: str = os.path.basename(image_url.split("?")[0]) or f"image_{month}_{year}.jpg"
        output_path: str = os.path.join(out_directory, filename)

        with open(output_path, "wb") as file_pointer:
            chunk: bytes
            for chunk in image_response.iter_content(chunk_size=8192):
                file_pointer.write(chunk)
        return output_path

    try:
        image_path: str = download_image(month, year, os.getcwd())
    except Exception as exception_instance:
        print(f"Skipping {month} {year}: {exception_instance}")
        return False

    schema_rows = [
        "Generation Charge per kWh",
        "PPD Incentive per kWh",
        "Power Act Reduction per kWh",
        "Transmission System Charge per kWh",
        "Ancillary Services System Charge per kWh",
        "System Loss per kWh",
        "Distribution System Charge per kWh",
        "Supply System Charge per kWh",
        "Retail Customer Charge per month per customer (Metering)",
        "Metering System Charge per kWh",
        "Capital Expenditures (RFSC) per kWh",
        "Senior Citizen Discount Subsidy per kWh",
        "Lifeline Rate Subsidy per kWh",
        "Missionary Electrification per kWh",
        "Environmental Charges per kWh",
        "UC - Stranded Debts per kWh",
        "FIT-All per kWh",
        "GEA-AI (Renewable) per kWh",
        "Total Rate/Kwh Before taxes",
        "Generation per kWh (Value Added Tax)",
        "Transmission per kWh (Value Added Tax)",
        "Ancillary Services per kWh (Value Added Tax)",
        "System Loss per kWh (Value Added Tax)",
        "Distribution per kWh (Value Added Tax)",
        "Fixed Distribution per customer (Value Added Tax)",
        "Total Rate per kWh after taxes",
        "Total Fixed charges per customer after taxes"
    ]

    def run_agy_extraction(prompt: str, target_desc: str) -> Any:
        print(f"Running agy extraction for {target_desc} ({month} {year})...")
        prompt_with_file = f"Analyze the image file located at '{os.path.abspath(image_path)}'. " + prompt
        execution_result = subprocess.run(
            ["agy", "--dangerously-skip-permissions", "--print", prompt_with_file], 
            capture_output=True, text=True, check=True
        )
        output_text = execution_result.stdout.strip()
        
        # Clean markdown wrappers if any
        if output_text.startswith("```"):
            first_newline = output_text.find("\n")
            if first_newline != -1:
                output_text = output_text[first_newline:]
            else:
                output_text = output_text[3:]
        if output_text.endswith("```"):
            output_text = output_text[:-3]
        output_text = output_text.strip()
        
        return json.loads(output_text)

    success = False
    try:
        # 1. Scrape Residential Base
        prompt_res = (
            "You are an expert data parser. Extract the billing rates for the 'Residential' (or 'Residential Base') "
            "connection class from this image. Map them to a flat JSON dictionary with the following keys. If a rate is not found "
            "or is blank, use 0.0:\n"
            + "\n".join(f"- {key}" for key in schema_rows)
            + "\n\nOutput ONLY valid JSON. No markdown formatting, no explanations, no wrapping."
        )
        residential_base = run_agy_extraction(prompt_res, "Residential Base")

        # 2. Scrape Low Voltage Dictionary
        prompt_low = (
            "You are an expert data parser. Extract the billing rates for the 'Low Voltage' connection classes "
            "from this image. The classes are: 'Commercial', 'Pub. Bldg.' (Public Building), 'Industrial', and 'St. Light' (Street Light).\n"
            "For each of these classes, extract the rates and map them to the following keys. If a rate is not found or is blank, use 0.0:\n"
            + "\n".join(f"- {key}" for key in schema_rows)
            + "\n\nOutput ONLY valid JSON structured exactly like this:\n"
            "{\n"
            "  \"Commercial\": { ... },\n"
            "  \"Pub. Bldg.\": { ... },\n"
            "  \"Industrial\": { ... },\n"
            "  \"St. Light\": { ... }\n"
            "}\n"
            "No markdown formatting, no explanations."
        )
        low_voltage_dictionary = run_agy_extraction(prompt_low, "Low Voltage")

        # 3. Scrape High Voltage Dictionary
        prompt_high = (
            "You are an expert data parser. Extract the billing rates for the 'High Voltage' connection classes "
            "from this image. The classes are: 'Commercial', 'Pub. Bldg.' (Public Building), and 'Industrial'.\n"
            "For each of these classes, extract the rates and map them to the following keys. If a rate is not found or is blank, use 0.0:\n"
            + "\n".join(f"- {key}" for key in schema_rows)
            + "\n\nOutput ONLY valid JSON structured exactly like this:\n"
            "{\n"
            "  \"Commercial\": { ... },\n"
            "  \"Pub. Bldg.\": { ... },\n"
            "  \"Industrial\": { ... }\n"
            "}\n"
            "No markdown formatting, no explanations."
        )
        high_voltage_dict = run_agy_extraction(prompt_high, "High Voltage")

        schema = {
            "Power Rate Billing": {
                "Residential": residential_base,
                "Low Voltage": low_voltage_dictionary,
                "High Voltage": high_voltage_dict
            }
        }

        os.makedirs(rates_directory, exist_ok=True)
        with open(billing_path, "w", encoding="utf-8") as file_pointer:
            json.dump(schema, file_pointer, indent=4)
        print(f"Success! Saved to: {billing_path}")
        success = True

    except json.JSONDecodeError as json_error:
        print(f"Failed to parse JSON for {month}: {json_error}")
    except subprocess.CalledProcessError as parse_error:
        print(f"Failed to parse {month} with agy: {parse_error}")
        print(f"agy error output: {parse_error.stderr}")
    except Exception as parse_error:
        print(f"Unexpected error while parsing {month}: {parse_error}")
    finally:
        if os.path.exists(image_path):
            os.remove(image_path)
            
    return success


def cleanup_old_rates(target_months: list[tuple[str, int]]) -> list[str]:
    """
    Remove rate JSON files that do not correspond to the target months.

    Parameters
    ----------
    target_months : list[tuple[str, int]]
        List of target months to keep.

    Returns
    -------
    list[str]
        A list of filenames that were successfully removed.
    """
    global rates_directory
    removed_files: list[str] = []
    if not os.path.exists(rates_directory): 
        return removed_files
        
    valid_files: set[str] = {f"{month.lower()}.json" for month, year in target_months}

    filename: str
    for filename in os.listdir(rates_directory):
        # Any required here: os.listdir returns untyped str
        if filename.endswith(".json") and filename not in valid_files:
            try:
                os.remove(os.path.join(rates_directory, filename))
                print(f"Cleaned up old rate file: {filename}")
                removed_files.append(filename)
            except OSError as os_error:
                print(f"Error removing {filename}: {os_error}")
    return removed_files


def main() -> None:
    """
    Command line entry point to run the billing scraping routines.
    """
    global rates_directory
    os.makedirs(rates_directory, exist_ok=True)

    parser: argparse.ArgumentParser = argparse.ArgumentParser(description="Billing Scraping CLI")
    parser.add_argument("--scrape-billing-data", action="store_true", help="Run the scraping routine.")
    args: argparse.Namespace = parser.parse_args()
    
    # Defaults to scraping if run without args for easy automation
    if args.scrape_billing_data or True:
        target_months: list[tuple[str, int]] = get_target_months()

        added_months: list[str] = []
        for month, year in target_months:
            new_scrape: bool = parse_billing_with_agy(month, year)
            if new_scrape:
                added_months.append(f"{month.lower()}.json")

        removed_files: list[str] = cleanup_old_rates(target_months)

        git_status_check = subprocess.run(
            ["git", "status", "--porcelain", "front-end/rates"],
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        has_pending_git_changes: bool = bool(git_status_check.stdout.strip())

        if added_months or removed_files or has_pending_git_changes:
            commit_messages: list[str] = []
            if added_months:
                commit_messages.append(f"Add new rates data for {', '.join(added_months)}")
            if removed_files:
                commit_messages.append(f"Remove old rates: {', '.join(removed_files)}")
            if not commit_messages and has_pending_git_changes:
                commit_messages.append("Update front-end rates data")
            
            commit_message: str = " | ".join(commit_messages)
            
            try:
                print(f"Executing Git push with message: {commit_message}")
                git_push_all(commit_message)
            except subprocess.CalledProcessError as git_error:
                print(f"Git push failed with exit code: {git_error.returncode}")
                print(f"Git error output: {git_error.stderr}")
            except Exception as git_error:
                print(f"Git push failed unexpectedly: {git_error}")


if __name__ == "__main__":
    main()