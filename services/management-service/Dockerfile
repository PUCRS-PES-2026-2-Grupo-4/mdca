FROM python:3.11-slim

# Define o diretório de trabalho dentro do container
WORKDIR /app

# Instala as dependências de sistema necessárias (ex: compilação C para drivers do Postgres)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Caso seja adicionado um requirements.txt no futuro, basta descomentar:
# COPY requirements.txt .
# RUN pip install --no-cache-dir -r requirements.txt

# Instala o driver psycopg para o PostgreSQL
RUN pip install --no-cache-dir "psycopg[binary]"

# Copia todo o código-fonte atual para dentro do container
COPY . /app

# A porta mapeada no docker-compose é a 8081
EXPOSE 8081

# Como ainda não temos uma API (ex: FastAPI ou Flask) implementada num main.py,
# rodamos um servidor HTTP simples na porta correta para manter o container vivo
# e atender ao mapeamento de porta do docker-compose.
# Quando a API for criada, substitua esta linha (ex: CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8081"]).
CMD ["python", "-m", "http.server", "8081"]
