(define-constant ERR-NOT-AUTHORIZED (err u100))
(define-constant ERR-INVALID-STUDENT (err u101))
(define-constant ERR-INVALID-CREDENTIAL (err u102))
(define-constant ERR-ALREADY-ISSUED (err u103))
(define-constant ERR-INVALID-HASH (err u104))
(define-constant ERR-INVALID-TITLE (err u105))
(define-constant ERR-INVALID-DESCRIPTION (err u106))
(define-constant ERR-INVALID-EXPIRY (err u107))
(define-constant ERR-CREDENTIAL-EXPIRED (err u108))
(define-constant ERR-INVALID-ISSUER (err u109))
(define-constant ERR-INVALID-STATUS (err u110))
(define-constant ERR-INVALID-METADATA (err u111))
(define-constant ERR-INVALID-CATEGORY (err u112))
(define-constant ERR-INVALID-GRADE (err u113))
(define-constant ERR-INVALID-LEVEL (err u114))
(define-constant ERR-INVALID-FIELD (err u115))
(define-constant ERR-INVALID-UPDATE (err u116))
(define-constant ERR-NOT-OWNER (err u117))
(define-constant ERR-ALREADY-REVOKED (err u118))
(define-constant ERR-INVALID-REVOCATION-REASON (err u119))
(define-constant ERR-MAX-CREDENTIALS-EXCEEDED (err u120))
(define-constant ERR-INVALID-PRINCIPAL (err u121))
(define-constant ERR-INVALID-TIMESTAMP (err u122))
(define-constant ERR-AUTHORITY-NOT-VERIFIED (err u123))
(define-constant ERR-INVALID-CURRENCY (err u124))
(define-constant ERR-INVALID-AMOUNT (err u125))

(define-data-var next-credential-id uint u0)
(define-data-var max-credentials-per-student uint u50)
(define-data-var issuance-fee uint u500)
(define-data-var authority-contract (optional principal) none)

(define-map Credentials
  { student-id: principal, credential-id: uint }
  {
    issuer: principal,
    credential-hash: (buff 32),
    title: (string-ascii 100),
    description: (string-ascii 500),
    issue-date: uint,
    expiry-date: (optional uint),
    is-valid: bool,
    category: (string-ascii 50),
    grade: (optional (string-ascii 10)),
    level: (optional uint),
    field: (string-ascii 100),
    metadata: (optional (buff 1024)),
    revocation-reason: (optional (string-ascii 200))
  }
)

(define-map CredentialsByStudent
  principal
  (list 50 uint)
)

(define-map CredentialUpdates
  { student-id: principal, credential-id: uint }
  {
    update-title: (string-ascii 100),
    update-description: (string-ascii 500),
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-credential (student principal) (id uint))
  (map-get? Credentials { student-id: student, credential-id: id })
)

(define-read-only (get-credential-updates (student principal) (id uint))
  (map-get? CredentialUpdates { student-id: student, credential-id: id })
)

(define-read-only (get-credentials-for-student (student principal))
  (default-to (list) (map-get? CredentialsByStudent student))
)

(define-read-only (is-credential-valid (student principal) (id uint))
  (match (get-credential student id)
    cred
      (and (get is-valid cred)
           (match (get expiry-date cred)
             exp (or (is-none exp) (> exp block-height))
             true))
    false)
)

(define-private (validate-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-HASH))
)

(define-private (validate-title (title (string-ascii 100)))
  (if (and (> (len title) u0) (<= (len title) u100))
      (ok true)
      (err ERR-INVALID-TITLE))
)

(define-private (validate-description (desc (string-ascii 500)))
  (if (<= (len desc) u500)
      (ok true)
      (err ERR-INVALID-DESCRIPTION))
)

(define-private (validate-expiry (expiry (optional uint)))
  (match expiry
    exp (if (> exp block-height) (ok true) (err ERR-INVALID-EXPIRY))
    (ok true))
)

(define-private (validate-category (cat (string-ascii 50)))
  (if (and (> (len cat) u0) (<= (len cat) u50))
      (ok true)
      (err ERR-INVALID-CATEGORY))
)

(define-private (validate-grade (grade (optional (string-ascii 10))))
  (match grade
    g (if (<= (len g) u10) (ok true) (err ERR-INVALID-GRADE))
    (ok true))
)

(define-private (validate-level (level (optional uint)))
  (ok true)
)

(define-private (validate-field (field (string-ascii 100)))
  (if (<= (len field) u100)
      (ok true)
      (err ERR-INVALID-FIELD))
)

(define-private (validate-metadata (meta (optional (buff 1024))))
  (match meta
    m (if (<= (len m) u1024) (ok true) (err ERR-INVALID-METADATA))
    (ok true))
)

(define-private (validate-revocation-reason (reason (optional (string-ascii 200))))
  (match reason
    r (if (<= (len r) u200) (ok true) (err ERR-INVALID-REVOCATION-REASON))
    (ok true))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p tx-sender))
      (ok true)
      (err ERR-INVALID-PRINCIPAL))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-credentials-per-student (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID_UPDATE))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-credentials-per-student new-max)
    (ok true)
  )
)

(define-public (set-issuance-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-AMOUNT))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set issuance-fee new-fee)
    (ok true)
  )
)

(define-public (issue-credential
  (student principal)
  (hash (buff 32))
  (title (string-ascii 100))
  (desc (string-ascii 500))
  (expiry (optional uint))
  (category (string-ascii 50))
  (grade (optional (string-ascii 10)))
  (level (optional uint))
  (field (string-ascii 100))
  (metadata (optional (buff 1024)))
)
  (let (
        (next-id (var-get next-credential-id))
        (issuer tx-sender)
        (student-creds (get-credentials-for-student student))
        (authority (var-get authority-contract))
      )
    (asserts! (<= (len student-creds) (var-get max-credentials-per-student)) (err ERR-MAX-CREDENTIALS-EXCEEDED))
    (asserts! (is-some (contract-call? .InstitutionRegistry get-institution issuer)) (err ERR-INVALID-ISSUER))
    (asserts! (is-some (contract-call? .StudentRegistry get-student student)) (err ERR-INVALID-STUDENT))
    (asserts! (is-none (map-get? Credentials { student-id: student, credential-id: next-id })) (err ERR-ALREADY-ISSUED))
    (try! (validate-hash hash))
    (try! (validate-title title))
    (try! (validate-description desc))
    (try! (validate-expiry expiry))
    (try! (validate-category category))
    (try! (validate-grade grade))
    (try! (validate-level level))
    (try! (validate-field field))
    (try! (validate-metadata metadata))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get issuance-fee) tx-sender authority-recipient))
    )
    (map-set Credentials { student-id: student, credential-id: next-id }
      {
        issuer: issuer,
        credential-hash: hash,
        title: title,
        description: desc,
        issue-date: block-height,
        expiry-date: expiry,
        is-valid: true,
        category: category,
        grade: grade,
        level: level,
        field: field,
        metadata: metadata,
        revocation-reason: none
      }
    )
    (map-set CredentialsByStudent student (unwrap-panic (as-max-len? (append student-creds next-id) u50)))
    (var-set next-credential-id (+ next-id u1))
    (print { event: "credential-issued", id: next-id, student: student })
    (ok next-id)
  )
)

(define-public (update-credential
  (student principal)
  (id uint)
  (new-title (string-ascii 100))
  (new-desc (string-ascii 500))
)
  (let ((cred (map-get? Credentials { student-id: student, credential-id: id })))
    (match cred
      c
        (begin
          (asserts! (is-eq (get issuer c) tx-sender) (err ERR-NOT-AUTHORIZED))
          (asserts! (get is-valid c) (err ERR-INVALID-STATUS))
          (try! (validate-title new-title))
          (try! (validate-description new-desc))
          (map-set Credentials { student-id: student, credential-id: id }
            (merge c {
              title: new-title,
              description: new-desc
            })
          )
          (map-set CredentialUpdates { student-id: student, credential-id: id }
            {
              update-title: new-title,
              update-description: new-desc,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "credential-updated", id: id, student: student })
          (ok true)
        )
      (err ERR-INVALID-CREDENTIAL)
    )
  )
)

(define-public (revoke-credential
  (student principal)
  (id uint)
  (reason (string-ascii 200))
)
  (let ((cred (map-get? Credentials { student-id: student, credential-id: id })))
    (match cred
      c
        (begin
          (asserts! (is-eq (get issuer c) tx-sender) (err ERR-NOT-AUTHORIZED))
          (asserts! (get is-valid c) (err ERR-ALREADY-REVOKED))
          (try! (validate-revocation-reason (some reason)))
          (map-set Credentials { student-id: student, credential-id: id }
            (merge c {
              is-valid: false,
              revocation-reason: (some reason)
            })
          )
          (print { event: "credential-revoked", id: id, student: student })
          (ok true)
        )
      (err ERR-INVALID-CREDENTIAL)
    )
  )
)

(define-public (get-next-credential-id)
  (ok (var-get next-credential-id))
)