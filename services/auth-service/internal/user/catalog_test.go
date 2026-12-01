package user

import "testing"

func TestValidRoles(t *testing.T) {
	for _, role := range ValidRoles {
		if !IsValidRole(role) {
			t.Errorf("expected %q to be a valid role", role)
		}
	}
	for _, role := range []string{"user", "aluno", "professor", "super-admin"} {
		if IsValidRole(role) {
			t.Errorf("expected %q to be an invalid role", role)
		}
	}
}

func TestHasRole(t *testing.T) {
	if !HasRole([]string{"finance", "admin"}, "admin") {
		t.Error("expected admin role to be present")
	}
	if HasRole([]string{"finance"}, "admin") {
		t.Error("expected admin role to be absent")
	}
}

func TestValidStatuses(t *testing.T) {
	for _, status := range ValidStatuses {
		if !IsValidStatus(status) {
			t.Errorf("expected %q to be a valid status", status)
		}
	}
	if IsValidStatus("nope") {
		t.Error("expected nope to be an invalid status")
	}
}

func TestIsActive(t *testing.T) {
	if !(&User{Status: StatusActive}).IsActive() {
		t.Error("expected active user to be active")
	}
	for _, status := range []string{"inactive", "banned", "", "ACTIVE"} {
		if (&User{Status: status}).IsActive() {
			t.Errorf("expected status %q to be refused", status)
		}
	}
}
