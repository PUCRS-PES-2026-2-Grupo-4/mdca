from datetime import datetime
import re


def check_if_matches_filter(instance: dict, filter: dict) -> bool:
    for f in filter:
        #print(type(filter[f]), "==", type([]), "?", type(filter[f]) == type([]))
        if type(filter[f]) == type([]):
            # Lógica de ou
            #print(instance[f], "not in", filter[f], "?", instance[f] not in filter[f])
            if instance[f] not in filter[f]:
                return False
        else:
            if f in instance:
                if filter[f] != instance[f]:
                    return False
            else:
                if not filtros_especiais(f,filter[f],instance): 
                    return False
    return True

def filtros_especiais(nome, valor_filtro, instancia:dict) -> bool:
    match nome:
        case "periodo": return filtro_periodo(valor_filtro, instancia)
        case "filtro_nome": return filtro_nome(valor_filtro, instancia)
        case _: return False

def filtro_periodo(valor_filtro, instancia:dict) -> bool:
    # print("Chegamos aqui")
    # print(instancia["data_inicio"], "<=", valor_filtro, " ? ", instancia["data_inicio"] <= valor_filtro)
    # print(instancia["data_fim"], ">=", valor_filtro, " ? ", instancia["data_fim"] >= valor_filtro)
    return instancia["data_inicio"] <= valor_filtro and \
           instancia["data_fim"] >= valor_filtro

def filtro_nome(valor_filtro, instancia:dict) -> bool:
    if re.search(f".*{valor_filtro}.*",instancia["nome"],re.IGNORECASE): return True
    return False