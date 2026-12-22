import { PrismaClient, RoleName, AccountStatus, CopyStatus, BookCondition } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding BPCIT Central Library database...");

  // 1. Roles
  const roleNames: RoleName[] = [
    RoleName.SUPER_ADMIN,
    RoleName.LIBRARIAN,
    RoleName.FACULTY,
    RoleName.STUDENT,
  ];

  const roles: Record<string, { id: string }> = {};
  for (const name of roleNames) {
    roles[name] = await prisma.role.upsert({
      where: { name },
      update: {},
      create: {
        name,
        description: `${name} role for BPCIT CLMS`,
      },
    });
  }

  // 2. Permissions
  const permissionCodes = [
    "users:manage",
    "books:create",
    "books:update",
    "books:delete",
    "circulation:issue",
    "circulation:return",
    "reservations:approve",
    "fines:collect",
    "fines:waive",
    "reports:export",
    "settings:manage",
    "audit:view",
  ];

  const permissions: Record<string, { id: string }> = {};
  for (const code of permissionCodes) {
    permissions[code] = await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description: `Permission to ${code.replace(":", " ")}` },
    });
  }

  // Assign all permissions to SUPER_ADMIN
  for (const code of permissionCodes) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: roles[RoleName.SUPER_ADMIN].id,
          permissionId: permissions[code].id,
        },
      },
      update: {},
      create: {
        roleId: roles[RoleName.SUPER_ADMIN].id,
        permissionId: permissions[code].id,
      },
    });
  }

  // 3. Library Branch & Shelves
  const mainBranch = await prisma.libraryBranch.upsert({
    where: { code: "MAIN" },
    update: {},
    create: {
      code: "MAIN",
      name: "BPCIT Central Library",
      location: "Academic Block A, Ground Floor, Krishnagar",
    },
  });

  const cseShelf = await prisma.shelf.upsert({
    where: { branchId_code: { branchId: mainBranch.id, code: "CSE-R1-S1" } },
    update: {},
    create: {
      branchId: mainBranch.id,
      code: "CSE-R1-S1",
      rackNumber: "Rack 01",
      floor: "Ground Floor",
      section: "Computer Science & Technology",
    },
  });

  // 4. Departments, Courses, Semesters (BPCIT)
  const departmentsData = [
    { code: "CST", name: "Computer Science & Technology" },
    { code: "EE", name: "Electrical Engineering" },
    { code: "ME", name: "Mechanical Engineering" },
    { code: "CE", name: "Civil Engineering" },
    { code: "ETCE", name: "Electronics & Telecommunication Engineering" },
    { code: "CSE", name: "Computer Science and Engineering" },
    { code: "ECE", name: "Electronics and Communication Engineering" },
  ];

  const departments: Record<string, { id: string }> = {};
  for (const dept of departmentsData) {
    departments[dept.code] = await prisma.department.upsert({
      where: { code: dept.code },
      update: {},
      create: dept,
    });
  }

  const cstCourse = await prisma.course.upsert({
    where: { code: "DIP-CST" },
    update: {},
    create: {
      code: "DIP-CST",
      name: "Diploma in Computer Science & Technology",
      durationYrs: 3,
      departmentId: departments["CST"].id,
    },
  });

  let sem5 = await prisma.semester.findUnique({
    where: { courseId_number: { courseId: cstCourse.id, number: 5 } },
  });
  if (!sem5) {
    for (let i = 1; i <= 6; i++) {
      const s = await prisma.semester.create({
        data: { number: i, name: `Semester ${i}`, courseId: cstCourse.id },
      });
      if (i === 5) sem5 = s;
    }
  }

  // 5. System Settings (Configurable Policy Engine)
  const defaultSettings = [
    { key: "student_max_borrow_limit", value: "6", description: "Default max books a student can borrow" },
    { key: "faculty_max_borrow_limit", value: "10", description: "Default max books a faculty member can borrow" },
    { key: "student_borrow_days", value: "14", description: "Loan duration in days for students" },
    { key: "faculty_borrow_days", value: "30", description: "Loan duration in days for faculty" },
    { key: "max_renewals", value: "2", description: "Maximum renewals allowed per borrow" },
    { key: "grace_period_days", value: "1", description: "Grace period days after due date before fines apply" },
    { key: "student_daily_fine_inr", value: "5", description: "Overdue fine per day in INR for students" },
    { key: "faculty_daily_fine_inr", value: "0", description: "Overdue fine per day in INR for faculty" },
    { key: "max_fine_per_book_inr", value: "500", description: "Maximum overdue fine cap per book in INR" },
    { key: "reservation_expiry_hours", value: "48", description: "Hours before an approved reservation expires" },
  ];

  for (const setting of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

  // 6. Demo Users (Password for all seed accounts: "Bpcit@2026")
  const defaultPasswordHash = await bcrypt.hash("Bpcit@2026", 12);

  await prisma.user.upsert({
    where: { email: "admin@bpcit.ac.in" },
    update: {},
    create: {
      email: "admin@bpcit.ac.in",
      passwordHash: defaultPasswordHash,
      fullName: "Dr. Subhankar Sen (Super Admin)",
      phone: "+91-9000000001",
      status: AccountStatus.ACTIVE,
      roleId: roles[RoleName.SUPER_ADMIN].id,
    },
  });

  await prisma.user.upsert({
    where: { email: "librarian@bpcit.ac.in" },
    update: {},
    create: {
      email: "librarian@bpcit.ac.in",
      passwordHash: defaultPasswordHash,
      fullName: "Ananya Chatterjee (Chief Librarian)",
      phone: "+91-9000000002",
      status: AccountStatus.ACTIVE,
      roleId: roles[RoleName.LIBRARIAN].id,
      librarianProfile: {
        create: {
          employeeCode: "BPCIT-LIB-001",
          designation: "Chief Librarian",
          branchId: mainBranch.id,
          canManageBooks: true,
          canCollectFines: true,
          canWaiveFines: true,
        },
      },
    },
  });

  if (sem5) {
    await prisma.user.upsert({
      where: { email: "student1@bpcit.ac.in" },
      update: {},
      create: {
        email: "student1@bpcit.ac.in",
        passwordHash: defaultPasswordHash,
        fullName: "Dip Paul",
        phone: "+91-9000000003",
        status: AccountStatus.ACTIVE,
        roleId: roles[RoleName.STUDENT].id,
        studentProfile: {
          create: {
            studentCode: "BPCIT-STU-2026-0001",
            enrollmentNumber: "D242501001",
            departmentId: departments["CST"].id,
            courseId: cstCourse.id,
            semesterId: sem5.id,
            academicYear: "2026-2027",
            studentBarcodeValue: "D242501001",
            isEmailVerified: true,
            maxBorrowLimit: 6,
            approvedAt: new Date(),
          },
        },
      },
    });
  }

  // 7. Sequence Initializers & Sample Book Catalog + Physical Copies
  await prisma.catalogIdSequence.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, lastNumber: 1 },
  });

  await prisma.copyIdSequence.upsert({
    where: { year: 2026 },
    update: {},
    create: { year: 2026, lastNumber: 3 },
  });

  const publisher = await prisma.publisher.upsert({
    where: { name: "McGraw Hill Education" },
    update: {},
    create: { name: "McGraw Hill Education", country: "India" },
  });

  const author = await prisma.author.upsert({
    where: { name: "Abraham Silberschatz" },
    update: {},
    create: { name: "Abraham Silberschatz" },
  });

  const category = await prisma.category.upsert({
    where: { slug: "database-systems" },
    update: {},
    create: { name: "Database Systems", slug: "database-systems" },
  });

  const sampleBook = await prisma.bookCatalog.upsert({
    where: { catalogCode: "BOOK-000001" },
    update: {},
    create: {
      catalogCode: "BOOK-000001",
      title: "Database System Concepts",
      isbn10: "0078022150",
      isbn13: "9780078022159",
      edition: "7th Edition",
      publicationYear: 2019,
      language: "English",
      subject: "Database Management Systems",
      semesters: [4, 5, 6],
      keywords: ["DBMS", "SQL", "Database", "Transactions", "Silberschatz"],
      description: "Comprehensive textbook on relational databases, SQL, transactions, and storage.",
      pageCount: 1376,
      publisherId: publisher.id,
      departmentId: departments["CST"].id,
      defaultShelfId: cseShelf.id,
      authors: { create: [{ authorId: author.id, isPrimary: true }] },
      categories: { create: [{ categoryId: category.id }] },
    },
  });

  const copyCodes = ["BPCIT-2026-000001", "BPCIT-2026-000002", "BPCIT-2026-000003"];
  for (const copyCode of copyCodes) {
    await prisma.bookCopy.upsert({
      where: { copyCode },
      update: {},
      create: {
        copyCode,
        barcodeValue: copyCode,
        qrCodeValue: JSON.stringify({ copyCode, catalogCode: sampleBook.catalogCode }),
        catalogId: sampleBook.id,
        branchId: mainBranch.id,
        shelfId: cseShelf.id,
        status: CopyStatus.AVAILABLE,
        condition: BookCondition.NEW,
        purchasePrice: 850.0,
      },
    });
  }

  console.log("✅ Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    throw e;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
