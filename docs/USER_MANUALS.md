# BPCIT Central Library Management System — User Manuals

## 1. Student Manual
- **Registration & Approval**: Register at `/register` using your BPCIT enrollment number, department, course, and semester. Your account becomes active once approved by the librarian.
- **Searching Books**: Open **Book Catalog** to search by title, author, ISBN, or subject, and check live `Available / Total` copies and shelf/rack locations.
- **Borrowing & Renewal**: View your issued books and due dates under **My Borrowings**. Active, non-overdue books without pending reservations can be renewed directly.
- **Reservations & Fines**: Reserve books under **Reservations** and view any overdue fines or payment receipts under **Fines & Payments**.

## 2. Librarian Manual
- **Approving Students**: Open **Student Approvals** (or your Dashboard) to approve pending student registrations.
- **Adding Books & Physical Copies**: Open **Book Inventory** → **Add New Book**. The system automatically generates a catalog ID (`BOOK-XXXXXX`) and unique physical copy IDs (`BPCIT-2026-XXXXXX`).
- **Printing Barcode & QR Labels**: Visit `/librarian/labels/<catalogId>` to print Code128 + QR sticker sheets for physical books.
- **Issuing & Returning Books**: Open **Scan & Circulation**. Scan a book's barcode with a USB scanner, webcam, or enter the Copy ID manually. Enter the student's ID/enrollment/email to issue, or click **Confirm Return** to process returns and auto-calculate overdue fines.
- **Collecting Fines**: Open **Fines Collection** to record Cash/UPI/Card payments and generate receipt numbers (`FIN-YYYY-XXXXXX`).

## 3. Super Admin Manual
- **User Governance**: Open **Users & Approvals** to search members, approve registrations, or suspend/reactivate accounts (suspending immediately revokes active sessions).
- **Library Policies & Holidays**: Open **Policies & Fines** to configure borrowing limits, loan durations, grace periods, daily fine rates (₹), max fine caps, and college holidays.
- **Reports & Exports**: Open **Audit & Security** to view department usage, popular books, and export inventory reports in **CSV**, **Excel (.xlsx)**, or **PDF** format.
