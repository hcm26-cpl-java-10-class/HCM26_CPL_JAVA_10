import { jsPDF } from "jspdf";

export const PLATFORM_BRAND = {
  shortCode: "RB",
  name: "RBAC System",
  tagline: "Online Learning Platform",
} as const;

export interface CertificatePdfData {
  studentName: string;
  courseName: string;
  issuedAt: string;
  verificationUrl: string;
  credentialCode?: string;
  instructorName?: string | null;
  skills?: string[];
  qrImageUrl?: string;
}

export function buildLinkedInCertUrl(params: {
  courseName: string;
  issuedAt?: string;
  credentialId?: string;
  verificationUrl: string;
}): string {
  const url = new URL("https://www.linkedin.com/profile/add");

  url.searchParams.set("startTask", "CERTIFICATION_NAME");
  url.searchParams.set(
    "name",
    params.courseName || "Course Completion Certificate"
  );
  url.searchParams.set("organizationName", PLATFORM_BRAND.name);

  if (params.issuedAt) {
    const parsed = new Date(params.issuedAt);

    if (!Number.isNaN(parsed.getTime())) {
      url.searchParams.set("issueYear", String(parsed.getFullYear()));
      url.searchParams.set("issueMonth", String(parsed.getMonth() + 1));
    }
  }

  if (params.credentialId) {
    url.searchParams.set("certId", params.credentialId);
  }

  if (params.verificationUrl) {
    url.searchParams.set("certUrl", params.verificationUrl);
  }

  return url.toString();
}

function sanitizeFilename(value: string): string {
  return (
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 80) || "Course"
  );
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;

    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }

      current = word;

      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines.length > 0 ? lines : [text];
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();

    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number
) {
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
  ctx.textAlign = "left";
}

export async function downloadCertificate(
  data: CertificatePdfData
): Promise<void> {
  const width = 2480;
  const height = 1754;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");

  const filename = sanitizeFilename(data.courseName || "Course");

  if (!ctx) {
    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(22);
    pdf.setTextColor(49, 46, 129);
    pdf.text("Certificate of Completion", 25, 45);

    pdf.setFontSize(16);
    pdf.setTextColor(30, 41, 59);
    pdf.text(data.studentName || "Student", 25, 75);
    pdf.text(data.courseName || "Course", 25, 95);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text(`Issued on: ${data.issuedAt || "-"}`, 25, 130);

    if (data.verificationUrl) {
      pdf.text(`Verify: ${data.verificationUrl}`, 25, 140);
    }

    pdf.save(`Certificate-${filename}.pdf`);
    return;
  }

  const fontStack =
    'Inter, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

  // =====================================================
  // COLORS - RBAC SYSTEM BLUE / INDIGO THEME
  // =====================================================

  const colors = {
    primary: "#3730a3",
    primaryDark: "#312e81",
    blue: "#1d4ed8",
    blueLight: "#eff6ff",
    blueBorder: "#bfdbfe",
    blueSoft: "#dbeafe",
    text: "#1e293b",
    textSecondary: "#475569",
    textMuted: "#64748b",
    border: "#cbd5e1",
    white: "#ffffff",
    green: "#059669",
    red: "#dc2626",
  };

  // =====================================================
  // BACKGROUND
  // =====================================================

  ctx.fillStyle = colors.white;
  ctx.fillRect(0, 0, width, height);

  // Blue decorative corner gradients
  const topGradient = ctx.createLinearGradient(0, 0, 650, 500);
  topGradient.addColorStop(0, "#dbeafe");
  topGradient.addColorStop(1, "#ffffff");

  ctx.fillStyle = topGradient;
  ctx.beginPath();
  ctx.moveTo(85, 85);
  ctx.lineTo(760, 85);
  ctx.lineTo(85, 560);
  ctx.closePath();
  ctx.fill();

  const bottomGradient = ctx.createLinearGradient(
    width - 700,
    height - 500,
    width,
    height
  );

  bottomGradient.addColorStop(0, "#ffffff");
  bottomGradient.addColorStop(1, "#dbeafe");

  ctx.fillStyle = bottomGradient;
  ctx.beginPath();
  ctx.moveTo(width - 85, height - 85);
  ctx.lineTo(width - 760, height - 85);
  ctx.lineTo(width - 85, height - 560);
  ctx.closePath();
  ctx.fill();

  // Decorative circles
  ctx.strokeStyle = "#dbeafe";
  ctx.lineWidth = 5;

  ctx.beginPath();
  ctx.arc(150, 150, 95, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(width - 150, height - 150, 125, 0, Math.PI * 2);
  ctx.stroke();

  // =====================================================
  // CERTIFICATE BORDER
  // =====================================================

  ctx.strokeStyle = colors.blue;
  ctx.lineWidth = 8;
  ctx.strokeRect(72, 72, width - 144, height - 144);

  ctx.strokeStyle = colors.blueBorder;
  ctx.lineWidth = 3;
  ctx.strokeRect(98, 98, width - 196, height - 196);

  // =====================================================
  // BRAND LOGO
  // =====================================================

  ctx.fillStyle = colors.primary;
  ctx.fillRect(175, 160, 120, 120);

  ctx.fillStyle = colors.white;
  ctx.font = `700 46px ${fontStack}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillText(PLATFORM_BRAND.shortCode, 235, 220);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = colors.primaryDark;
  ctx.font = `700 48px ${fontStack}`;
  ctx.fillText(PLATFORM_BRAND.name, 325, 215);

  ctx.fillStyle = colors.textMuted;
  ctx.font = `500 26px ${fontStack}`;
  ctx.fillText(PLATFORM_BRAND.tagline, 325, 260);

  // =====================================================
  // TOP RIGHT INFORMATION
  // =====================================================

  ctx.textAlign = "right";
  ctx.fillStyle = colors.blue;
  ctx.font = `600 24px ${fontStack}`;

  ctx.fillText(
    "OFFICIAL LEARNING ACHIEVEMENT",
    width - 175,
    210
  );

  if (data.credentialCode) {
    ctx.fillStyle = colors.primaryDark;
    ctx.font = `600 24px monospace`;

    ctx.fillText(
      data.credentialCode,
      width - 175,
      255
    );
  }

  ctx.textAlign = "left";

  // =====================================================
  // BLUE CERTIFICATE RIBBON
  // =====================================================

  const rx = width - 380;
  const ry = 330;
  const rw = 205;
  const rh = 315;

  ctx.fillStyle = colors.blue;
  ctx.fillRect(rx, ry, rw, rh);

  ctx.beginPath();
  ctx.moveTo(rx, ry + rh);
  ctx.lineTo(rx + rw, ry + rh);
  ctx.lineTo(rx + rw / 2, ry + rh + 66);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#93c5fd";
  ctx.lineWidth = 4;

  ctx.beginPath();
  ctx.arc(rx + rw / 2, ry + 108, 48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = colors.white;
  ctx.font = `700 32px ${fontStack}`;

  drawCenteredText(ctx, "✓", rx + rw / 2, ry + 119);

  ctx.font = `700 22px ${fontStack}`;
  drawCenteredText(ctx, "COURSE", rx + rw / 2, ry + 215);
  drawCenteredText(ctx, "COMPLETION", rx + rw / 2, ry + 248);

  ctx.fillStyle = "#dbeafe";
  ctx.font = `500 18px ${fontStack}`;
  drawCenteredText(ctx, "VERIFIED", rx + rw / 2, ry + 286);

  // =====================================================
  // MAIN CERTIFICATE CONTENT
  // =====================================================

  const leftX = 175;
  const contentMaxWidth = 1720;

  ctx.fillStyle = colors.blue;
  ctx.font = `700 30px ${fontStack}`;
  ctx.fillText("CERTIFICATE OF COMPLETION", leftX, 455);

  // Blue underline
  ctx.fillStyle = colors.primary;
  ctx.fillRect(leftX, 485, 150, 7);

  ctx.fillStyle = colors.textSecondary;
  ctx.font = `400 34px ${fontStack}`;
  ctx.fillText("This certifies that", leftX, 565);

  // =====================================================
  // STUDENT NAME
  // =====================================================

  const studentName = data.studentName?.trim() || "Student";

  let studentSize = 86;

  ctx.font = `700 ${studentSize}px ${fontStack}`;

  while (
    studentSize > 52 &&
    ctx.measureText(studentName).width > contentMaxWidth
  ) {
    studentSize -= 4;
    ctx.font = `700 ${studentSize}px ${fontStack}`;
  }

  const studentLines = wrapText(
    ctx,
    studentName,
    contentMaxWidth,
    2
  );

  ctx.fillStyle = colors.primaryDark;
  let cursorY = 675;

  for (const line of studentLines) {
    ctx.fillText(line, leftX, cursorY);
    cursorY += studentSize * 1.18;
  }

  // =====================================================
  // COURSE DESCRIPTION
  // =====================================================

  ctx.fillStyle = colors.textSecondary;
  ctx.font = `400 32px ${fontStack}`;

  ctx.fillText(
    "has successfully completed all coursework and assessments for",
    leftX,
    cursorY + 15
  );

  // =====================================================
  // COURSE NAME
  // =====================================================

  const courseName = data.courseName?.trim() || "Course";

  let courseSize = 58;

  ctx.font = `700 ${courseSize}px ${fontStack}`;

  while (
    courseSize > 38 &&
    ctx.measureText(courseName).width > contentMaxWidth
  ) {
    courseSize -= 4;
    ctx.font = `700 ${courseSize}px ${fontStack}`;
  }

  const courseLines = wrapText(
    ctx,
    courseName,
    contentMaxWidth,
    2
  );

  ctx.fillStyle = colors.blue;
  let courseY = cursorY + 95;

  for (const line of courseLines) {
    ctx.fillText(line, leftX, courseY);
    courseY += courseSize * 1.2;
  }

  // =====================================================
  // SKILLS
  // =====================================================

  if (data.skills && data.skills.length > 0) {
    const skillsText = `Skills verified: ${data.skills
      .slice(0, 4)
      .join("  ·  ")}`;

    ctx.fillStyle = colors.textSecondary;
    ctx.font = `500 25px ${fontStack}`;

    ctx.fillText(
      skillsText,
      leftX,
      Math.min(courseY + 25, 1190)
    );
  }

  // =====================================================
  // FOOTER DIVIDER
  // =====================================================

  const footerTop = 1280;

  ctx.strokeStyle = colors.blueBorder;
  ctx.lineWidth = 4;

  ctx.beginPath();
  ctx.moveTo(leftX, footerTop);
  ctx.lineTo(width - 175, footerTop);
  ctx.stroke();

  // =====================================================
  // FOOTER - ISSUE DATE
  // =====================================================

  ctx.fillStyle = colors.blue;
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText("ISSUED ON", leftX, footerTop + 65);

  ctx.fillStyle = colors.text;
  ctx.font = `700 34px ${fontStack}`;

  ctx.fillText(
    data.issuedAt?.trim() || "—",
    leftX,
    footerTop + 115
  );

  if (data.instructorName) {
    ctx.fillStyle = colors.textMuted;
    ctx.font = `500 23px ${fontStack}`;

    ctx.fillText(
      `Instructor: ${data.instructorName}`,
      leftX,
      footerTop + 170
    );
  }

  // =====================================================
  // FOOTER - VERIFICATION URL
  // =====================================================

  const verifyX = 860;

  ctx.fillStyle = colors.blue;
  ctx.font = `700 22px ${fontStack}`;

  ctx.fillText(
    "VERIFY CREDENTIAL ONLINE",
    verifyX,
    footerTop + 65
  );

  const url = data.verificationUrl?.trim() || "";

  if (url) {
    ctx.fillStyle = colors.primary;
    ctx.font = `500 22px monospace`;

    const urlLines = wrapText(ctx, url, 1050, 2);

    urlLines.forEach((line, index) => {
      ctx.fillText(
        line,
        verifyX,
        footerTop + 112 + index * 35
      );
    });
  }

  ctx.fillStyle = colors.textMuted;
  ctx.font = `400 20px ${fontStack}`;

  ctx.fillText(
    "Scan the QR code or visit the verification URL to confirm authenticity.",
    verifyX,
    footerTop + 205
  );

  // =====================================================
  // FOOTER - QR CODE
  // =====================================================

  const qrSize = 220;
  const qrX = width - 175 - qrSize;
  const qrY = footerTop + 42;

  // QR background
  ctx.fillStyle = colors.white;
  ctx.fillRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 24);

  ctx.strokeStyle = colors.blueBorder;
  ctx.lineWidth = 4;

  ctx.strokeRect(
    qrX - 12,
    qrY - 12,
    qrSize + 24,
    qrSize + 24
  );

  if (data.qrImageUrl) {
    const qrImg = await loadImage(data.qrImageUrl);

    if (qrImg) {
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
    } else {
      ctx.fillStyle = colors.blueLight;
      ctx.fillRect(qrX, qrY, qrSize, qrSize);

      ctx.fillStyle = colors.primary;
      ctx.font = `700 24px ${fontStack}`;

      drawCenteredText(
        ctx,
        "VERIFY",
        qrX + qrSize / 2,
        qrY + qrSize / 2
      );
    }
  } else {
    ctx.fillStyle = colors.blueLight;
    ctx.fillRect(qrX, qrY, qrSize, qrSize);

    ctx.fillStyle = colors.primary;
    ctx.font = `700 24px ${fontStack}`;

    drawCenteredText(
      ctx,
      "VERIFY",
      qrX + qrSize / 2,
      qrY + qrSize / 2
    );
  }

  // =====================================================
  // EXPORT PDF
  // =====================================================

  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const imgData = canvas.toDataURL("image/png", 1.0);

  pdf.addImage(
    imgData,
    "PNG",
    0,
    0,
    297,
    210
  );

  // Clickable verification link
  if (url) {
    pdf.link(102, 162, 125, 18, { url });
  }

  pdf.save(`Certificate-${filename}.pdf`);
}
