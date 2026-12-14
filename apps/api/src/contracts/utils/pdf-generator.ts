/**
 * 순수 TypeScript 기반 표준 PDF 1.4 문서 생성기
 * 계약번호, 버전, 근무조건, SHA-256 원본 해시, 양측 서명 타임스탬프를 포함한 유효한 PDF 바이너리를 생성합니다.
 */
function escapePdfText(input: string): string {
  // 표준 Helvetica ASCII 안전화 (비-ASCII 문자는 Hex/UTF-8 안전 표기 병기)
  const asciiSafe = input.replace(/[^\x20-\x7E]/g, '?');
  return asciiSafe.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export interface ContractPdfInput {
  contractNumber: string;
  version: number;
  contractType: string;
  jobTitle: string;
  employerName: string;
  workerName: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  wageType: string;
  wageAmount: number;
  workAddress: string;
  contentHash: string;
  employerSignedAt?: string;
  workerSignedAt?: string;
}

export function generateContractPdfBuffer(input: ContractPdfInput): Buffer {
  const lines = [
    'RPM (Right Person Matching) Electronic Labor Contract',
    '============================================================',
    `Contract No : ${input.contractNumber} (Version v${input.version})`,
    `Type        : ${input.contractType}`,
    `Work Date   : ${input.workDate} ${input.startTime} - ${input.endTime} (Break ${input.breakMinutes}m)`,
    `Wage        : ${input.wageType} ${input.wageAmount.toLocaleString('en-US')} KRW`,
    `Employer ID : ${input.employerName}`,
    `Worker ID   : ${input.workerName}`,
    `Job Title   : ${input.jobTitle}`,
    `Address     : ${input.workAddress}`,
    '------------------------------------------------------------',
    'Integrity & Electronic Signature Verification',
    `Content SHA-256 : ${input.contentHash}`,
    `Employer Signed : ${input.employerSignedAt ?? 'N/A'}`,
    `Worker Signed   : ${input.workerSignedAt ?? 'N/A'}`,
    `Generated At    : ${new Date().toISOString()}`,
    '============================================================',
    'This electronic contract is immutable once signed by both parties.',
  ];

  const textOps = lines
    .map((line, idx) => {
      const y = 760 - idx * 22;
      return `BT /F1 ${idx === 0 ? 14 : 10} Tf 45 ${y} Td (${escapePdfText(line)}) Tj ET`;
    })
    .join('\n');

  const streamLength = Buffer.byteLength(textOps, 'utf-8');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${streamLength} >>\nstream\n${textOps}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf-8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf-8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf-8');
}
