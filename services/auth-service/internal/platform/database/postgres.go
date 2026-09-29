package database

import (
	"database/sql"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/dialect/pgdialect"
	"github.com/uptrace/bun/driver/pgdriver"
)

func Open(databaseURL string) (*bun.DB, error) {
	connector := pgdriver.NewConnector(pgdriver.WithDSN(databaseURL))
	sqlDB := sql.OpenDB(connector)
	return bun.NewDB(sqlDB, pgdialect.New()), nil
}
