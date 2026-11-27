# PaperCraft School Studio

Personal school tool to scan teachers' rough/handwritten question paper photos and convert them into **same-formatting editable Word documents (`.docx`)** and **printable PDFs**.

## Quick Start

Double-click `Start-PaperStudio.bat` (or run `npm.cmd run dev` in this folder) and open `http://localhost:5173`.

## Scenarios Handled

1. **Rough Photo / Crooked Scan Cleanup**: Upload or paste (`Ctrl+V`) phone photos, crop regions, rotate, straighten tilt, and apply **Magic Scan (B&W)**, **Sharpen**, or **Brighten**.
2. **Multi-Page Question Papers**: Add multiple pages, reorder them, and scan all pages into a single formatted paper.
3. **Handwriting & Bilingual Support**:
   - **Offline Free OCR (`Tesseract.js`)**: Works without any API key for English, Hindi, or English + Hindi (`eng+hin`).
   - **AI Vision Mode (Gemini / OpenAI / Local Ollama)**: Ideal for messy cursive handwriting, math superscripts/subscripts, tables, and complex formatting.
4. **Raw Text Formatter**: Paste rough WhatsApp/Notepad questions and auto-format sections, MCQs, blanks, match tables, and `[marks]`.
5. **Word-Like A4 Editor**: Side-by-side preview of the rough image next to an editable A4 Word sheet with bold/italic/underline, superscript/subscript, math/science symbols, MCQ grids, Match-the-Following tables, `OR` dividers, passage boxes, diagram placeholders, and live **Total Marks Checker**.
6. **School Branding**: Save School Name, Logo, Address, Watermark, and Footer once in **School Header**.
7. **Export & Print**:
   - **Export Word (`.docx`)** with real tables, right-aligned marks, logo, and formatting.
   - **Print / Save PDF** in **Standard A4 (1-Up)** or **2-Up Half-Sheet Landscape** (prints 2 papers per A4 sheet to save paper!).
"# paper-app" 
