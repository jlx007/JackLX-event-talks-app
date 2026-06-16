import os
import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template
from bs4 import BeautifulSoup
from datetime import datetime

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

def parse_release_notes():
    headers = {"User-Agent": USER_AGENT}
    response = requests.get(FEED_URL, headers=headers)
    if response.status_code != 200:
        raise Exception(f"Failed to fetch release notes: HTTP {response.status_code}")
    
    xml_data = response.content
    
    # Atom namespace
    namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
    
    root = ET.fromstring(xml_data)
    
    updates = []
    
    for entry in root.findall('atom:entry', namespaces):
        # Date is usually the title of the entry, e.g. "June 15, 2026"
        entry_title = entry.find('atom:title', namespaces)
        date_str = entry_title.text.strip() if entry_title is not None else "Unknown Date"
        
        # Updated datetime
        updated_elem = entry.find('atom:updated', namespaces)
        updated_str = updated_elem.text.strip() if updated_elem is not None else ""
        
        # Parse ISO datetime if possible for sorting/filtering
        parsed_date = None
        if updated_str:
            try:
                # E.g. 2026-06-15T00:00:00-07:00
                parsed_date = datetime.fromisoformat(updated_str)
            except Exception:
                pass
        
        # Link
        link_elem = entry.find("atom:link[@rel='alternate']", namespaces)
        if link_elem is None:
            link_elem = entry.find("atom:link", namespaces)
        link_str = link_elem.attrib.get('href', '').strip() if link_elem is not None else ""
        
        # Content
        content_elem = entry.find('atom:content', namespaces)
        if content_elem is None or not content_elem.text:
            continue
            
        content_html = content_elem.text.strip()
        
        soup = BeautifulSoup(content_html, 'html.parser')
        
        # We need to split updates by headings (h1, h2, h3, h4, etc.)
        # If there are no headings, treat the entire content as one update of type 'General'
        headers_found = soup.find_all(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
        
        if not headers_found:
            desc_html = str(soup)
            plain_text = soup.get_text().strip()
            updates.append({
                'date': date_str,
                'updated': updated_str,
                'timestamp': parsed_date.isoformat() if parsed_date else None,
                'type': 'Update',
                'description': desc_html,
                'plain_text': plain_text,
                'link': link_str
            })
        else:
            # We have headers. Let's slice the HTML by headers.
            # We can traverse the elements in the soup.
            current_type = None
            current_elements = []
            
            for child in soup.contents:
                # Check if this child is a header
                if child.name in ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']:
                    # If we already have a type, save the accumulated content before starting a new one
                    if current_type is not None:
                        desc_html = "".join([str(el) for el in current_elements]).strip()
                        plain_text = BeautifulSoup(desc_html, 'html.parser').get_text().strip()
                        updates.append({
                            'date': date_str,
                            'updated': updated_str,
                            'timestamp': parsed_date.isoformat() if parsed_date else None,
                            'type': current_type,
                            'description': desc_html,
                            'plain_text': plain_text,
                            'link': link_str
                        })
                        current_elements = []
                    current_type = child.get_text().strip()
                else:
                    # If child is text/element before the first header, give it a default type
                    if current_type is None:
                        # Only create default if it contains non-whitespace text
                        if child.get_text().strip():
                            current_type = 'Update'
                            current_elements.append(child)
                    else:
                        current_elements.append(child)
                        
            # Save the final chunk
            if current_type is not None:
                desc_html = "".join([str(el) for el in current_elements]).strip()
                plain_text = BeautifulSoup(desc_html, 'html.parser').get_text().strip()
                updates.append({
                    'date': date_str,
                    'updated': updated_str,
                    'timestamp': parsed_date.isoformat() if parsed_date else None,
                    'type': current_type,
                    'description': desc_html,
                    'plain_text': plain_text,
                    'link': link_str
                })
                
    return updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    try:
        notes = parse_release_notes()
        return jsonify({
            'success': True,
            'count': len(notes),
            'notes': notes
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
