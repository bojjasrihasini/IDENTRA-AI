ROLE_PERMISSIONS = {
    "Security Admin": {"enroll", "delete", "verify", "override", "settings", "audit"},
    "Compliance Auditor": {"audit", "reports", "verify"},
    "Campus Coordinator": {"enroll", "verify", "attendance"},
    "Clinical Supervisor": {"enroll", "verify", "override", "attendance"},
    "Operator": {"verify", "detect"},
}


def has_permission(role: str, required: str) -> bool:
    return required in ROLE_PERMISSIONS.get(role, set())
