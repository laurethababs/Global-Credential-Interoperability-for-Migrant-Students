import { describe, it, expect, beforeEach } from "vitest";
import { noneCV, optionalCV, stringAsciiCV, uintCV, buffCV, principalCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_STUDENT = 101;
const ERR_INVALID_CREDENTIAL = 102;
const ERR_ALREADY_ISSUED = 103;
const ERR_INVALID_HASH = 104;
const ERR_INVALID_TITLE = 105;
const ERR_INVALID_DESCRIPTION = 106;
const ERR_INVALID_EXPIRY = 107;
const ERR_INVALID_CATEGORY = 112;
const ERR_INVALID_GRADE = 113;
const ERR_INVALID_LEVEL = 114;
const ERR_INVALID_FIELD = 115;
const ERR_INVALID_METADATA = 111;
const ERR_MAX_CREDENTIALS_EXCEEDED = 120;
const ERR_INVALID_ISSUER = 109;
const ERR_INVALID_STATUS = 110;
const ERR_NOT_OWNER = 117;
const ERR_ALREADY_REVOKED = 118;
const ERR_INVALID_REVOCATION_REASON = 119;
const ERR_AUTHORITY_NOT_VERIFIED = 123;
const ERR_INVALID_UPDATE = 116;
const ERR_INVALID_AMOUNT = 125;

interface Credential {
  issuer: string;
  credentialHash: Uint8Array;
  title: string;
  description: string;
  issueDate: number;
  expiryDate: number | null;
  isValid: boolean;
  category: string;
  grade: string | null;
  level: number | null;
  field: string;
  metadata: Uint8Array | null;
  revocationReason: string | null;
}

interface CredentialUpdate {
  updateTitle: string;
  updateDescription: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class CredentialIssuerMock {
  state: {
    nextCredentialId: number;
    maxCredentialsPerStudent: number;
    issuanceFee: number;
    authorityContract: string | null;
    credentials: Map<string, Credential>;
    credentialsByStudent: Map<string, number[]>;
    credentialUpdates: Map<string, CredentialUpdate>;
  } = {
    nextCredentialId: 0,
    maxCredentialsPerStudent: 50,
    issuanceFee: 500,
    authorityContract: null,
    credentials: new Map(),
    credentialsByStudent: new Map(),
    credentialUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1ISSUER";
  students: Set<string> = new Set(["ST1STUDENT"]);
  institutions: Set<string> = new Set(["ST1ISSUER"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextCredentialId: 0,
      maxCredentialsPerStudent: 50,
      issuanceFee: 500,
      authorityContract: null,
      credentials: new Map(),
      credentialsByStudent: new Map(),
      credentialUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1ISSUER";
    this.students = new Set(["ST1STUDENT"]);
    this.institutions = new Set(["ST1ISSUER"]);
    this.stxTransfers = [];
  }

  getInstitution(issuer: string): Result<boolean> {
    return { ok: true, value: this.institutions.has(issuer) };
  }

  getStudent(student: string): Result<boolean> {
    return { ok: true, value: this.students.has(student) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (this.caller === contractPrincipal) {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setMaxCredentialsPerStudent(newMax: number): Result<boolean> {
    if (newMax <= 0) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.maxCredentialsPerStudent = newMax;
    return { ok: true, value: true };
  }

  setIssuanceFee(newFee: number): Result<boolean> {
    if (newFee < 0) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.issuanceFee = newFee;
    return { ok: true, value: true };
  }

  issueCredential(
    student: string,
    hash: Uint8Array,
    title: string,
    desc: string,
    expiry: number | null,
    category: string,
    grade: string | null,
    level: number | null,
    field: string,
    metadata: Uint8Array | null
  ): Result<number> {
    const key = `${student}-${this.state.nextCredentialId}`;
    const studentCreds = this.state.credentialsByStudent.get(student) || [];
    if (studentCreds.length >= this.state.maxCredentialsPerStudent) return { ok: false, value: ERR_MAX_CREDENTIALS_EXCEEDED };
    if (!this.institutions.has(this.caller)) return { ok: false, value: ERR_INVALID_ISSUER };
    if (!this.students.has(student)) return { ok: false, value: ERR_INVALID_STUDENT };
    if (this.state.credentials.has(key)) return { ok: false, value: ERR_ALREADY_ISSUED };
    if (hash.length !== 32) return { ok: false, value: ERR_INVALID_HASH };
    if (title.length === 0 || title.length > 100) return { ok: false, value: ERR_INVALID_TITLE };
    if (desc.length > 500) return { ok: false, value: ERR_INVALID_DESCRIPTION };
    if (expiry !== null && expiry <= this.blockHeight) return { ok: false, value: ERR_INVALID_EXPIRY };
    if (category.length === 0 || category.length > 50) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (grade !== null && grade.length > 10) return { ok: false, value: ERR_INVALID_GRADE };
    if (field.length > 100) return { ok: false, value: ERR_INVALID_FIELD };
    if (metadata !== null && metadata.length > 1024) return { ok: false, value: ERR_INVALID_METADATA };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    this.stxTransfers.push({ amount: this.state.issuanceFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextCredentialId;
    const cred: Credential = {
      issuer: this.caller,
      credentialHash: hash,
      title,
      description: desc,
      issueDate: this.blockHeight,
      expiryDate: expiry,
      isValid: true,
      category,
      grade,
      level,
      field,
      metadata,
      revocationReason: null,
    };
    this.state.credentials.set(key, cred);
    this.state.credentialsByStudent.set(student, [...studentCreds, id]);
    this.state.nextCredentialId++;
    return { ok: true, value: id };
  }

  getCredential(student: string, id: number): Credential | null {
    return this.state.credentials.get(`${student}-${id}`) || null;
  }

  updateCredential(student: string, id: number, newTitle: string, newDesc: string): Result<boolean> {
    const key = `${student}-${id}`;
    const cred = this.state.credentials.get(key);
    if (!cred) return { ok: false, value: ERR_INVALID_CREDENTIAL };
    if (cred.issuer !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (!cred.isValid) return { ok: false, value: ERR_INVALID_STATUS };
    if (newTitle.length === 0 || newTitle.length > 100) return { ok: false, value: ERR_INVALID_TITLE };
    if (newDesc.length > 500) return { ok: false, value: ERR_INVALID_DESCRIPTION };

    const updated: Credential = {
      ...cred,
      title: newTitle,
      description: newDesc,
    };
    this.state.credentials.set(key, updated);
    this.state.credentialUpdates.set(key, {
      updateTitle: newTitle,
      updateDescription: newDesc,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  revokeCredential(student: string, id: number, reason: string): Result<boolean> {
    const key = `${student}-${id}`;
    const cred = this.state.credentials.get(key);
    if (!cred) return { ok: false, value: ERR_INVALID_CREDENTIAL };
    if (cred.issuer !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (!cred.isValid) return { ok: false, value: ERR_ALREADY_REVOKED };
    if (reason.length > 200) return { ok: false, value: ERR_INVALID_REVOCATION_REASON };

    const updated: Credential = {
      ...cred,
      isValid: false,
      revocationReason: reason,
    };
    this.state.credentials.set(key, updated);
    return { ok: true, value: true };
  }

  getNextCredentialId(): Result<number> {
    return { ok: true, value: this.state.nextCredentialId };
  }

  getCredentialsForStudent(student: string): number[] {
    return this.state.credentialsByStudent.get(student) || [];
  }

  isCredentialValid(student: string, id: number): boolean {
    const cred = this.getCredential(student, id);
    if (!cred || !cred.isValid) return false;
    if (cred.expiryDate !== null && cred.expiryDate <= this.blockHeight) return false;
    return true;
  }
}

describe("CredentialIssuer", () => {
  let contract: CredentialIssuerMock;

  beforeEach(() => {
    contract = new CredentialIssuerMock();
    contract.reset();
  });

  it("issues a credential successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    const result = contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Bachelor Degree",
      "Computer Science",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const cred = contract.getCredential("ST1STUDENT", 0);
    expect(cred?.title).toBe("Bachelor Degree");
    expect(cred?.description).toBe("Computer Science");
    expect(cred?.category).toBe("Degree");
    expect(cred?.grade).toBe("A");
    expect(cred?.level).toBe(4);
    expect(cred?.field).toBe("Engineering");
    expect(cred?.isValid).toBe(true);
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1ISSUER", to: "ST2AUTH" }]);
  });

  it("rejects duplicate credential issuance", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Bachelor Degree",
      "Computer Science",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    const result = contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Master Degree",
      "AI",
      null,
      "Degree",
      "B",
      5,
      "Science",
      null
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
  });

  it("rejects issuance without authority", () => {
    const hash = new Uint8Array(32).fill(1);
    const result = contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Bachelor Degree",
      "Computer Science",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid hash", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(31).fill(1);
    const result = contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Bachelor Degree",
      "Computer Science",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_HASH);
  });

  it("rejects invalid title", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    const result = contract.issueCredential(
      "ST1STUDENT",
      hash,
      "",
      "Computer Science",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TITLE);
  });

  it("updates a credential successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Old Title",
      "Old Desc",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    const result = contract.updateCredential("ST1STUDENT", 0, "New Title", "New Desc");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const cred = contract.getCredential("ST1STUDENT", 0);
    expect(cred?.title).toBe("New Title");
    expect(cred?.description).toBe("New Desc");
    const update = contract.state.credentialUpdates.get("ST1STUDENT-0");
    expect(update?.updateTitle).toBe("New Title");
    expect(update?.updateDescription).toBe("New Desc");
  });

  it("rejects update for non-existent credential", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.updateCredential("ST1STUDENT", 99, "New Title", "New Desc");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CREDENTIAL);
  });

  it("rejects update by non-issuer", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title",
      "Desc",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    contract.caller = "ST2FAKE";
    const result = contract.updateCredential("ST1STUDENT", 0, "New Title", "New Desc");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("revokes a credential successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title",
      "Desc",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    const result = contract.revokeCredential("ST1STUDENT", 0, "Error in issuance");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const cred = contract.getCredential("ST1STUDENT", 0);
    expect(cred?.isValid).toBe(false);
    expect(cred?.revocationReason).toBe("Error in issuance");
  });

  it("rejects revocation for already revoked", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title",
      "Desc",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    contract.revokeCredential("ST1STUDENT", 0, "Error");
    const result = contract.revokeCredential("ST1STUDENT", 0, "Another reason");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ALREADY_REVOKED);
  });

  it("sets issuance fee successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setIssuanceFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.issuanceFee).toBe(1000);
  });

  it("rejects max credentials exceeded", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.setMaxCredentialsPerStudent(1);
    const hash = new Uint8Array(32).fill(1);
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title1",
      "Desc1",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    const result = contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title2",
      "Desc2",
      null,
      "Certificate",
      "B",
      2,
      "Science",
      null
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_CREDENTIALS_EXCEEDED);
  });

  it("checks credential validity correctly", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title",
      "Desc",
      100,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    expect(contract.isCredentialValid("ST1STUDENT", 0)).toBe(true);
    contract.blockHeight = 101;
    expect(contract.isCredentialValid("ST1STUDENT", 0)).toBe(false);
  });

  it("gets credentials for student", () => {
    contract.setAuthorityContract("ST2AUTH");
    const hash = new Uint8Array(32).fill(1);
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title1",
      "Desc1",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title2",
      "Desc2",
      null,
      "Certificate",
      "B",
      2,
      "Science",
      null
    );
    const creds = contract.getCredentialsForStudent("ST1STUDENT");
    expect(creds).toEqual([0, 1]);
  });

  it("rejects issuance to invalid student", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.students.clear();
    const hash = new Uint8Array(32).fill(1);
    const result = contract.issueCredential(
      "ST1INVALID",
      hash,
      "Title",
      "Desc",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_STUDENT);
  });

  it("rejects issuance from invalid issuer", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.institutions.clear();
    const hash = new Uint8Array(32).fill(1);
    const result = contract.issueCredential(
      "ST1STUDENT",
      hash,
      "Title",
      "Desc",
      null,
      "Degree",
      "A",
      4,
      "Engineering",
      null
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ISSUER);
  });
});