package user

var ValidStatuses = []string{"active", "inactive", "banned"}

func IsValidStatus(status string) bool {
	return contains(ValidStatuses, status)
}
