package category

import "github.com/uptrace/bun"

type Category struct {
	bun.BaseModel `bun:"table:categories,alias:c" swaggerignore:"true"`

	ID   int64  `bun:",pk,autoincrement" json:"id"`
	Name string `bun:"name,notnull" json:"name"`
	Kind string `bun:"kind,notnull" json:"kind"`
}
