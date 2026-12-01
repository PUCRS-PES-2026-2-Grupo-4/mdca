package http

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// cors lets the front call this service from another origin (Cloudflare Pages).
// The session travels in the Authorization header, never in cookies, so any
// origin is allowed and credentials are not.
func cors(c *gin.Context) {
	header := c.Writer.Header()
	header.Set("Access-Control-Allow-Origin", "*")
	// The front reads the download file name from it.
	header.Set("Access-Control-Expose-Headers", "Content-Disposition")

	if c.Request.Method == http.MethodOptions && c.GetHeader("Access-Control-Request-Method") != "" {
		header.Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE")
		header.Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		header.Set("Access-Control-Max-Age", "600")
		c.AbortWithStatus(http.StatusNoContent)
		return
	}
	c.Next()
}
