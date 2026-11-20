CREATE TABLE budget_profile (
    owner_id text PRIMARY KEY,
    salary_pence bigint NOT NULL CHECK (salary_pence >= 0)
);

CREATE TABLE bucket (
    owner_id text REFERENCES budget_profile,
    id text,
    name text NOT NULL,
    colour text NOT NULL,
    position integer NOT NULL,
    PRIMARY KEY (owner_id, id)
);

CREATE TABLE month_plan (
    owner_id text REFERENCES budget_profile,
    month date CHECK (extract(day FROM month) = 1),
    revision integer CHECK (revision > 0),
    income_pence bigint NOT NULL CHECK (income_pence >= 0),
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_id, month, revision)
);

CREATE TABLE allocation (
    owner_id text,
    month date,
    revision integer,
    bucket_id text,
    pence bigint NOT NULL CHECK (pence >= 0),
    PRIMARY KEY (owner_id, month, revision, bucket_id),
    FOREIGN KEY (owner_id, month, revision) REFERENCES month_plan,
    FOREIGN KEY (owner_id, bucket_id) REFERENCES bucket
);

CREATE TABLE bank_account (
    owner_id text REFERENCES budget_profile,
    id text,
    label text NOT NULL,
    PRIMARY KEY (owner_id, id)
);

CREATE TABLE bank_record (
    owner_id text,
    id text,
    account_id text NOT NULL,
    merchant text NOT NULL,
    signed_pence bigint NOT NULL CHECK (signed_pence <> 0),
    status text NOT NULL CHECK (status IN ('pending', 'posted')),
    purchase_on date,
    booked_on date,
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (owner_id, account_id) REFERENCES bank_account,
    CHECK ((status = 'posted') = (booked_on IS NOT NULL))
);

CREATE TABLE budget_decision (
    owner_id text,
    record_id text,
    bucket_id text,
    budget_month date NOT NULL CHECK (extract(day FROM budget_month) = 1),
    kind text NOT NULL CHECK (kind IN (
        'expense', 'repayment', 'repayment_credit', 'salary', 'refund', 'contribution', 'unresolved'
    )),
    approved boolean NOT NULL DEFAULT false,
    own_transfer boolean NOT NULL DEFAULT false,
    PRIMARY KEY (owner_id, record_id),
    FOREIGN KEY (owner_id, record_id) REFERENCES bank_record,
    FOREIGN KEY (owner_id, bucket_id) REFERENCES bucket
);
CREATE INDEX budget_decision_month_idx ON budget_decision (owner_id, budget_month);

CREATE TABLE match_proposal (
    owner_id text,
    id text,
    pending_id text NOT NULL,
    posted_id text NOT NULL,
    status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'confirmed', 'rejected')),
    decided_at timestamptz,
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (owner_id, pending_id) REFERENCES bank_record,
    FOREIGN KEY (owner_id, posted_id) REFERENCES bank_record,
    UNIQUE (owner_id, pending_id),
    UNIQUE (owner_id, posted_id),
    CHECK (pending_id <> posted_id)
);

CREATE TABLE budget_snapshot (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id text NOT NULL,
    month date NOT NULL,
    plan_revision integer NOT NULL,
    event_key text NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now(),
    result jsonb NOT NULL,
    UNIQUE (owner_id, month, event_key),
    FOREIGN KEY (owner_id, month, plan_revision) REFERENCES month_plan
);

CREATE TABLE budget_change (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id text NOT NULL REFERENCES budget_profile,
    target_id text NOT NULL,
    action text NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE fixture_job (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    queued_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz
);
