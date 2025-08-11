// src/pages/RelatorioAvarias.tsx
import React, { useState } from "react";
import styled from "styled-components";
import axios from "axios";

interface Servico {
	preco: string;
	servico: string;
}

interface Coordenadas {
	x: number;
	y: number;
}

interface Avaria {
	itemAvariado: string;
	tipoAvaria: string;
	coordenadas: {
		bottom_left: Coordenadas,
		bottom_rigth: Coordenadas,
		top_left: Coordenadas,
		top_right: Coordenadas
	};
	servico: Servico;
}

interface AnaliseResponse {
	avarias?: Avaria[];
}

export default function RelatorioAvarias() {
	const [images, setImages] = useState<File[]>([]);
	const [idPergunta, setIdPergunta] = useState("");
	const [idQuestionario, setIdQuestionario] = useState("");
	const [idEmpresa, setIdEmpresa] = useState("");
	const [placa, setPlaca] = useState("");
	const [analises, setAnalises] = useState<
		{ file: File; result: { avarias: Avaria[] }; finalImage: string }[]
	>([]);
	const [loading, setLoading] = useState(false);

	const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
		if (e.target.files && e.target.files[0]) {
			setImages([e.target.files[0]]);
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
				formData.append("idQuestionario", idQuestionario);
				formData.append("idPergunta", idPergunta);
				formData.append("idEmpresa", idEmpresa);
				formData.append("placa", placa);

				const response = await axios.post<AnaliseResponse>(
					"https://vex-n8n.f1givk.easypanel.host/webhook/acd3a0fe-1463-49ba-9dd5-f760ebac5faa",
					formData,
					{
						headers: { "Content-Type": "multipart/form-data" },
					}
				);

				console.log("data", response.data)

				const avs: Avaria[] = response?.data?.avarias ?? [];
				const finalImage = await gerarImagemComAvarias(img, avs);
				resultados.push({ file: img, result: { avarias: avs }, finalImage });
			} catch (err) {
				console.error("Erro ao analisar imagem:", img.name, err);
				const finalImage = await gerarImagemComAvarias(img, []);
				resultados.push({ file: img, result: { avarias: [] }, finalImage });
			}
		}

		console.log('resultados', JSON.stringify(resultados[0].result))

		setAnalises(resultados);
		setLoading(false);
	};

	const gerarImagemComAvarias = (file: File, avarias: Avaria[] = []): Promise<string> => {
		return new Promise((resolve) => {
			const img = new Image();
			img.src = URL.createObjectURL(file);

			img.onload = () => {
				const canvas = document.createElement("canvas");
				canvas.width = img.width;
				canvas.height = img.height;
				const ctx = canvas.getContext("2d");

				const toPixel = (val: any, size: number) => {
					if (val == null || isNaN(Number(val))) return 0;
					let n = typeof val === "string" && val.trim().endsWith("%") ? parseFloat(val) : Number(val);
					if (n <= 1) n = n * 100;
					if (n > 100) return Math.max(0, Math.min(size, Math.round(n)));
					return Math.round((n / 100) * size);
				};

				if (ctx) {
					ctx.clearRect(0, 0, canvas.width, canvas.height);
					ctx.drawImage(img, 0, 0);

					if (avarias.length > 0) {
						ctx.strokeStyle = "red";
						ctx.lineWidth = Math.max(2, Math.round(Math.min(canvas.width, canvas.height) / 300));
						const fontSize = Math.max(12, Math.round(Math.min(canvas.width, canvas.height) / 60));
						ctx.font = `${fontSize}px Arial`;
						ctx.fillStyle = "red";

						avarias.forEach((a) => {
							if (!a?.coordenadas) return;

							const coordsObj = a.coordenadas as any;
							const keys = ["top_left", "top_right", "bottom_left", "bottom_right"];
							const pts = keys
								.map((k) => {
									const p = coordsObj[k];
									if (!p) return null;
									return { x: toPixel(p.x, canvas.width), y: toPixel(p.y, canvas.height) };
								})
								.filter(Boolean) as { x: number; y: number }[];
							if (pts.length === 0) return;

							const xs = pts.map((p) => p.x);
							const ys = pts.map((p) => p.y);
							const left = Math.max(0, Math.min(...xs));
							const right = Math.max(...xs, left + 1);
							const top = Math.max(0, Math.min(...ys));
							const bottom = Math.max(...ys, top + 1);
							const width = Math.max(1, right - left);
							const height = Math.max(1, bottom - top);

							ctx.strokeRect(left, top, width, height);

							const text = a.tipoAvaria ?? "";
							let textX = left + 4;
							let textY = Math.max(fontSize + 4, top - 6);
							if (textY - fontSize < 0) textY = top + fontSize + 6;
							ctx.fillText(text, textX, textY);
						});
					}
				}

				const dataUrl = canvas.toDataURL("image/png");
				resolve(dataUrl);
			};

			img.onerror = () => {
				console.error("Erro ao carregar imagem para canvas:", file.name);
				resolve("");
			};
		});
	};


	return (
		<Container>
			<ContainerInputs>
				<h2>Relatório de Avarias</h2>

				<Label>Id Questionário:</Label>
				<Input type="text" value={idQuestionario} onChange={(e) => setIdQuestionario(e.target.value)} />

				<Label>Id Pergunta:</Label>
				<Input type="text" value={idPergunta} onChange={(e) => setIdPergunta(e.target.value)} />

				<Label>Id Empresa:</Label>
				<Input type="text" value={idEmpresa} onChange={(e) => setIdEmpresa(e.target.value)} />

				<Label>Placa:</Label>
				<Input type="text" value={placa} onChange={(e) => setPlaca(e.target.value)} />

				<UploadInput type="file" accept="image/*" onChange={handleImageUpload} />

				<Button disabled={images.length === 0 || loading} onClick={handleGerarRelatorio}>
					{loading ? "Analisando..." : "Gerar Relatório"}
				</Button>
			</ContainerInputs>

			<ContainerResults>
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
							</tr>
						</thead>
						<tbody>
							{analises.flatMap(({ file, result }, idx) =>
								(result.avarias ?? []).map((av, i) => (
									<tr key={`${idx}-${i}`}>
										<td>{file.name}</td>
										<td>{av.itemAvariado}</td>
										<td>{av.tipoAvaria}</td>
										<td>{av.servico?.preco ?? ""}</td>
										<td>{av.servico?.servico ?? ""}</td>
									</tr>
								))
							)}
						</tbody>
					</Table>
				)}
			</ContainerResults>
		</Container>
	);
}

const Container = styled.div`
	display: flex;
  	padding: 20px;
`;

const Label = styled.label`
  display: block;
  margin-top: 10px;
  font-weight: bold;
`;

const Input = styled.input`
  display: block;
  margin-bottom: 10px;
  padding: 6px;
  border: 1px solid #ccc;
  border-radius: 4px;
`;

const UploadInput = styled.input`
  margin-bottom: 10px;
  display: block;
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

const ContainerInputs = styled.div`
	display: flex;
	flex-direction: column;
	padding: 1rem;
	padding-right: 16rem;
`


const ContainerResults = styled.div`
	display: flex;
	flex-direction: column;
	gap: 16px;
`