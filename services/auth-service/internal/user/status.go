package user

var ValidStatuses = []string{"active", "inactive", "banned"}

func IsValidStatus(status string) bool {
	return contains(ValidStatuses, status)
}

// BlockedStatuses lists the statuses that may not sign in or use a session.
var BlockedStatuses = []string{"inactive", "banned"}

// IsBlocked reports whether a user with this status must be refused access.
func IsBlocked(status string) bool {
	return contains(BlockedStatuses, status)
}
