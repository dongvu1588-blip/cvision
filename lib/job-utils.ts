export function cleanJobString(value: string | null | undefined): string {
  if (!value) return "";

  let text = String(value).trim();

  // Gỡ các cặp dấu ngoặc kép thừa bọc bên ngoài do lỗi xuất/nhập CSV.
  while (
    text.length >= 2 &&
    ((text.startsWith('"') && text.endsWith('"')) ||
      (text.startsWith("“") && text.endsWith("”")))
  ) {
    text = text.slice(1, -1).trim();
  }

  // Bỏ dấu ngoặc kép mở/đóng bị lẻ ở đầu chuỗi tiêu đề (ví dụ: `"冲压生产组长...`).
  if (text.startsWith('"') && !text.slice(1).includes('"')) {
    text = text.slice(1).trim();
  }
  if (text.endsWith('"') && !text.slice(0, -1).includes('"')) {
    text = text.slice(0, -1).trim();
  }

  // Chuẩn hóa ngoặc kép escape kiểu CSV (`""` -> `"`).
  text = text.replace(/""/g, '"');

  return text.trim();
}

export function detectJobLanguageBadge(
  title: string,
  description?: string | null,
  requirements?: string | null
): string | null {
  const combined = `${title} ${description || ""} ${requirements || ""}`;
  if (/[\u4e00-\u9fff]/.test(combined)) {
    return "Song ngữ Trung – Việt";
  }
  if (/tiếng trung|hsk|chinese/i.test(combined)) {
    return "Ưu tiên Tiếng Trung";
  }
  if (/tiếng anh|ielts|toeic|english/i.test(combined)) {
    return "Ưu tiên Tiếng Anh";
  }
  return null;
}

export function sanitizeAndDeduplicateJobs<
  T extends {
    id: string;
    title: string;
    location?: string | null;
    salary?: string | null;
    description?: string | null;
    requirements?: string | null;
    company_name?: string | null;
    companies?: { name: string } | null;
  },
>(jobs: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];

  for (const job of jobs) {
    const cleanTitle = cleanJobString(job.title);
    const cleanLocation = cleanJobString(job.location) || null;
    const cleanSalary = cleanJobString(job.salary) || null;
    const cleanDescription = cleanJobString(job.description) || null;
    const cleanRequirements = cleanJobString(job.requirements) || null;
    const rawCompany =
      job.company_name !== undefined
        ? cleanJobString(job.company_name)
        : cleanJobString(job.companies?.name);

    const dedupeKey = [
      cleanTitle.toLocaleLowerCase("vi"),
      (rawCompany || "").toLocaleLowerCase("vi"),
      (cleanLocation || "").toLocaleLowerCase("vi"),
      (cleanSalary || "").toLocaleLowerCase("vi"),
    ].join("|");

    if (cleanTitle && seen.has(dedupeKey)) {
      continue;
    }
    if (cleanTitle) {
      seen.add(dedupeKey);
    }

    const next: T = {
      ...job,
      title: cleanTitle || job.title,
      location: cleanLocation,
      salary: cleanSalary,
      description: cleanDescription,
      requirements: cleanRequirements,
    };

    if ("company_name" in job) {
      (next as { company_name?: string | null }).company_name =
        rawCompany || null;
    }
    if ("companies" in job && job.companies) {
      (next as { companies?: { name: string } | null }).companies = rawCompany
        ? { name: rawCompany }
        : null;
    }

    result.push(next);
  }

  return result;
}
