package partner

import "github.com/uptrace/bun"

type Partner struct {
	bun.BaseModel `bun:"table:partners,alias:p" swaggerignore:"true"`

	ID   int64  `bun:",pk,autoincrement" json:"id"`
	Name string `bun:"name,notnull" json:"name"`
}
