package attachment

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"time"

	"github.com/uptrace/bun"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
)

const cleanupBatchSize = 100

// Cleaner remove do storage os arquivos enfileirados em attachment_deletions
// pelo trigger de delete da tabela attachments.
type Cleaner struct {
	db      *bun.DB
	objects storage.ObjectStore
}

func NewCleaner(db *bun.DB, objects storage.ObjectStore) *Cleaner {
	return &Cleaner{db: db, objects: objects}
}

// Run drena a fila a cada intervalo até o contexto ser cancelado.
func (c *Cleaner) Run(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		for {
			n, err := c.RunOnce(ctx)
			if err != nil {
				log.Printf("attachment cleanup: %v", err)
			}
			// Lote cheio: provavelmente há mais na fila, segue sem esperar.
			if err != nil || n < cleanupBatchSize {
				break
			}
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

type pendingDeletion struct {
	ID        int64  `bun:"id"`
	ObjectKey string `bun:"object_key"`
}

// RunOnce processa um lote e devolve quantos itens pegou. SKIP LOCKED deixa
// várias instâncias do serviço rodarem o worker sem pegar o mesmo item.
func (c *Cleaner) RunOnce(ctx context.Context) (int, error) {
	var n int
	var failed error
	err := c.db.RunInTx(ctx, &sql.TxOptions{}, func(ctx context.Context, tx bun.Tx) error {
		var pending []pendingDeletion
		err := tx.NewSelect().
			Table("attachment_deletions").
			Column("id", "object_key").
			OrderExpr("attempts, id").
			Limit(cleanupBatchSize).
			For("UPDATE SKIP LOCKED").
			Scan(ctx, &pending)
		if err != nil {
			return fmt.Errorf("select pending deletions: %w", err)
		}
		n = len(pending)
		for _, p := range pending {
			objCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
			err := c.objects.Delete(objCtx, p.ObjectKey)
			cancel()
			if err != nil {
				_, uerr := tx.NewUpdate().
					Table("attachment_deletions").
					Set("attempts = attempts + 1").
					Set("last_error = ?", err.Error()).
					Where("id = ?", p.ID).
					Exec(ctx)
				if uerr != nil {
					return fmt.Errorf("mark deletion %d as failed: %w", p.ID, uerr)
				}
				// Storage fora do ar: cada item restante esperaria o timeout com a
				// transação aberta. Para o lote e deixa o resto para o próximo ciclo.
				failed = fmt.Errorf("delete object %q: %w", p.ObjectKey, err)
				break
			}
			if _, err := tx.NewDelete().Table("attachment_deletions").Where("id = ?", p.ID).Exec(ctx); err != nil {
				return fmt.Errorf("dequeue deletion %d: %w", p.ID, err)
			}
		}
		return nil
	})
	if err == nil {
		// Devolve o erro só depois do commit, para a tentativa ficar registrada;
		// com erro, Run espera o próximo tick em vez de pegar outro lote.
		err = failed
	}
	return n, err
}
