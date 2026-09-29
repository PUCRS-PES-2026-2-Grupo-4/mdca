package user

// ValidRoles lists the roles known to the platform. Adding a new role is a
// single change here: it is picked up by register validation and the
// admin-only role/status management endpoints.
var ValidRoles = []string{"finance", "management", "admin"}

// DefaultRole is assigned to new users when no role is provided on register.
var DefaultRole = "finance"

func IsValidRole(role string) bool {
	return contains(ValidRoles, role)
}

func HasRole(roles []string, role string) bool {
	return contains(roles, role)
}

func contains(list []string, value string) bool {
	for _, item := range list {
		if item == value {
			return true
		}
	}
	return false
}
