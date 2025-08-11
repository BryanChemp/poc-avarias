// src/pages/RelatorioAvarias.tsx
import React, { useState } from "react";
import styled from "styled-components";
import axios from "axios";

interface Servico {
  preco: string;
  servico: string;
  motivo: string;
}

interface Coordenadas {
  x: number;
  y: number;
}

interface Avaria {
  itemAvariado: string;
  tipoAvaria: string;
  coordenadas: Coordenadas;
  servico: Servico;
}

interface AnaliseResponse {
  avarias?: Avaria[]; // pode vir undefined do backend
}

export default function RelatorioAvarias() {
  const [images, setImages] = useState<File[]>([]);
  const [analises, setAnalises] = useState<
    { file: File; result: { avarias: Avaria[] }; finalImage: string }[]
  >([]);
  const [loading, setLoading] = useState(false);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setImages(Array.from(e.target.files));
    }
  };

  const handleGerarRelatorio = async () => {
    if (images.length === 0) return;
    setLoading(true);
    const resultados: { file: File; result: { avarias: Avaria[] }; finalImage: string }[] = [];

    for (const img of images) {
      try {
        const formData = new FormData();
        formData.append("foto", img);

        const response = await axios.post<AnaliseResponse>(
          "https://vex-n8n.f1givk.easypanel.host/webhook/acd3a0fe-1463-49ba-9dd5-f760ebac5faa",
          formData,
          {
            headers: { "Content-Type": "multipart/form-data" },
          }
        );

        // Normaliza o resultado: garante um array (pode ser vazio)
        const avs: Avaria[] = response?.data?.avarias ?? [];

        // Gera imagem final (mesmo que avs seja vazio, a função retorna a imagem original)
        const finalImage = await gerarImagemComAvarias(img, avs);

        resultados.push({ file: img, result: { avarias: avs }, finalImage });
      } catch (err) {
        // Em caso de erro na requisição, não pare o processo.
        // Gera só a imagem original para manter o fluxo e registra avarias vazias.
        console.error("Erro ao analisar imagem:", img.name, err);
        const finalImage = await gerarImagemComAvarias(img, []);
        resultados.push({ file: img, result: { avarias: [] }, finalImage });
      }
    }

    setAnalises(resultados);
    setLoading(false);
  };

  const gerarImagemComAvarias = (file: File, avarias: Avaria[] = []): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = URL.createObjectURL(file);
      img.onload = () => {
        // usa tamanho real da imagem para manter a resolução original
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);

          // se não houver avarias, retornamos a imagem original (já desenhada)
          if (avarias.length > 0) {
            ctx.strokeStyle = "red";
            ctx.lineWidth = Math.max(2, Math.round(Math.min(canvas.width, canvas.height) / 300)); // largura adaptativa
            const fontSize = Math.max(12, Math.round(Math.min(canvas.width, canvas.height) / 60));
            ctx.font = `${fontSize}px Arial`;
            ctx.fillStyle = "red";

            avarias.forEach((a) => {
              // segurança: se coordenadas ausentes, pula
              if (!a?.coordenadas) return;

              // desenha um quadrado padrão (poderia ser substituído por bbox se disponível)
              const x = Number.isFinite(a.coordenadas.x) ? a.coordenadas.x : 0;
              const y = Number.isFinite(a.coordenadas.y) ? a.coordenadas.y : 0;

              // tamanho do retângulo fixo relativo à imagem (pode ser adaptado conforme API)
              const boxSize = Math.round(Math.min(canvas.width, canvas.height) / 8);

              // tenta manter a caixa dentro da imagem
              const drawX = Math.max(0, Math.min(x - Math.round(boxSize / 2), canvas.width - boxSize));
              const drawY = Math.max(0, Math.min(y - Math.round(boxSize / 2), canvas.height - boxSize));

              ctx.strokeRect(drawX, drawY, boxSize, boxSize);

              // texto acima do retângulo, com fallback de posição caso esteja no topo
              const text = a.tipoAvaria ?? "";
              const textX = drawX;
              const textY = Math.max(fontSize + 4, drawY - 6);
              ctx.fillText(text, textX, textY);
            });
          }
        }

        // transforma em data URL
        const dataUrl = canvas.toDataURL("image/png");
        resolve(dataUrl);
      };

      // em caso de erro ao carregar imagem, resolve com uma string vazia
      img.onerror = () => {
        console.error("Erro ao carregar image for canvas:", file.name);
        resolve("");
      };
    });
  };

  return (
    <Container>
      <h2>Relatório de Avarias</h2>
      <UploadInput type="file" accept="image/*" multiple onChange={handleImageUpload} />
      <br />
      <Button disabled={images.length === 0 || loading} onClick={handleGerarRelatorio}>
        {loading ? "Analisando..." : "Gerar Relatório"}
      </Button>

      <ImagesContainer>
        {analises.map(({ finalImage }, idx) => (
          <img key={idx} src={finalImage} alt={`Resultado ${idx}`} />
        ))}
      </ImagesContainer>

      {analises.length > 0 && (
        <Table>
          <thead>
            <tr>
              <th>Imagem</th>
              <th>Item Avariado</th>
              <th>Tipo Avaria</th>
              <th>Preço</th>
              <th>Serviço</th>
              <th>Motivo</th>
            </tr>
          </thead>
          <tbody>
            {analises.flatMap(({ file, result }, idx) =>
              // garante que result.avarias seja sempre um array
              (result.avarias ?? []).map((av, i) => (
                <tr key={`${idx}-${i}`}>
                  <td>{file.name}</td>
                  <td>{av.itemAvariado}</td>
                  <td>{av.tipoAvaria}</td>
                  <td>{av.servico?.preco ?? ""}</td>
                  <td>{av.servico?.servico ?? ""}</td>
                  <td>{av.servico?.motivo ?? ""}</td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      )}
    </Container>
  );
}

const Container = styled.div`
  padding: 20px;
`;

const UploadInput = styled.input`
  margin-bottom: 10px;
`;

const Button = styled.button<{ disabled?: boolean }>`
  padding: 10px 20px;
  background: ${({ disabled }) => (disabled ? "#ccc" : "#007bff")};
  color: white;
  border: none;
  cursor: ${({ disabled }) => (disabled ? "not-allowed" : "pointer")};
`;

const ImagesContainer = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  margin-top: 20px;

  img {
    width: 100%;
    height: auto;
    border: 1px solid #ccc;
  }
`;

const Table = styled.table`
  width: 100%;
  margin-top: 30px;
  border-collapse: collapse;
  th,
  td {
    border: 1px solid #ccc;
    padding: 8px;
  }
  th {
    background: #f4f4f4;
  }
`;
