package account

import "github.com/uptrace/bun"

type Account struct {
	bun.BaseModel `bun:"table:accounts,alias:a" swaggerignore:"true"`

	ID        int64  `bun:",pk,autoincrement" json:"id"`
	ProjectID int64  `bun:"project_id,notnull" json:"projectId"`
	Name      string `bun:"name,notnull" json:"name"`
	Number    string `bun:"number,notnull" json:"number"`
	Bank      string `bun:"bank,notnull" json:"bank"`
	Agency    string `bun:"agency,notnull" json:"agency"`
}
