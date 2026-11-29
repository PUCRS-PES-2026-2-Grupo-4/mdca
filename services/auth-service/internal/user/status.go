package user

var ValidStatuses = []string{"active", "inactive", "banned"}

// StatusActive is the only status allowed to log in and renew the session.
const StatusActive = "active"

func IsValidStatus(status string) bool {
	return contains(ValidStatuses, status)
}

// IsActive reports whether the user may log in and renew the session. Any
// status other than "active" (inactive, banned, or an unexpected value) is
// refused.
func (u *User) IsActive() bool {
	return u.Status == StatusActive
}
