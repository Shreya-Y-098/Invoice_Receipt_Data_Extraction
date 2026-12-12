**Invoice & Receipt Data Extraction System**

An AI-powered web application that automates invoice and receipt data extraction using Google Gemini AI. The system extracts important financial information from PDF and image files, validates the extracted data, identifies calculation mismatches, and generates structured output.

**Overview**

Manual invoice processing can be time-consuming and prone to human errors. This project aims to simplify invoice management by using Artificial Intelligence to extract, organize, and validate invoice information automatically.

Users can upload invoices or receipts and obtain structured information in a user-friendly interface.

**Features**

Invoice Upload: Supports PDF, JPG, JPEG, and PNG formats.

AI-Based Extraction: Uses Google Gemini API to extract invoice information.

Manual Text Input: Allows users to paste invoice text for extraction.

Data Validation: Checks extracted information for missing fields and calculation errors.

Mismatch Detection: Identifies differences between calculated and printed invoice totals.

Invoice Review: Displays original invoice information alongside extracted results.

Dashboard: Displays invoice processing statistics and extraction performance.

Accuracy Testing: Includes synthetic sample invoices for evaluating extraction accuracy.

Data Export: Supports exporting extracted information in JSON and CSV formats.

Extraction History: Provides access to previously recorded extraction results, depending on application storage.

**Technologies Used**

Technology

Purpose

React

Frontend development

TypeScript

Application development

Node.js

Backend runtime

Express.js

Backend API

Google Gemini API

AI-based data extraction

Vite

Development server and build tool

Multer

File upload handling

Zod

Data validation

Information Extracted

The application is designed to extract:

Vendor or company name

Invoice number

Invoice date

Customer details

Item descriptions

Quantity

Unit price

Subtotal

Tax amount

Discount

Final invoice total

**Project Structure**

## Project Structure

```text
invoice-receipt-data-extraction/
│
├── src/
│   ├── components/
│   ├── shared/
│   └── ...
│
├── server/
│   ├── geminiExtractor.ts
│   └── samples/
│
├── server.ts
├── package.json
├── vite.config.ts
├── .env.example
├── .gitignore
└── README.md
```
Note: The exact folders and files may vary depending on your project version.

**Installation and Setup**
**1** **Clone the repository**

git clone YOUR_GITHUB_REPOSITORY_URL

**2. Open the project folder**

cd invoice-receipt-data-extraction

**3. Install dependencies**

npm install

**4. Configure the Gemini API key**

Create a .env file in the root directory and add:

GEMINI_API_KEY=YOUR_GEMINI_API_KEY

Replace YOUR_GEMINI_API_KEY with your actual Google Gemini API key.

Get your API key from:

https://aistudio.google.com/apikey

Important: Never upload your .env file or expose your API key on GitHub.

**5. Run the application**

npm run dev

**6. Open in your browser**

Visit:

http://localhost:3000

**API Endpoints**

Method

Endpoint

Description

GET

/api/health

Checks server and API key status

GET

/api/samples

Retrieves sample invoices

GET

/api/samples/:id/file

Retrieves a sample invoice file

POST

/api/samples/:id/extract

Extracts data from a sample invoice

POST

/api/extract

Extracts data from uploaded files or text

POST

/api/validate

Validates edited invoice data

**Testing**

The application includes synthetic invoice samples to evaluate extraction performance.

Testing covers:

Correct invoice extraction.

Missing invoice information.

Incorrect total amounts.

PDF and image invoice processing.

Financial calculation validation.

**Future Enhancements**

Database integration for permanent invoice storage.

User authentication and authorization.

Bulk invoice processing.

Duplicate invoice detection.

Multilingual invoice recognition.

Cloud-based invoice storage.

Integration with accounting software.

Advanced financial reports and analytics.

**Limitations**

Extraction accuracy depends on invoice quality and formatting.

Handwritten or damaged invoices may require manual correction.

Gemini API usage is subject to API quotas and rate limits.

Internet connectivity is required for AI-based extraction.

Financial information should be verified before use.

**Project Objective**

The main objective of this project is to develop an intelligent invoice-processing system that reduces manual data entry, improves extraction efficiency, minimizes calculation errors, and simplifies financial document management.

**License**

This project is developed for educational and demonstration purposes. A license can be added when the project is ready for distribution.

**Developed as an AI-based Invoice & Receipt Data Extraction Project.**
